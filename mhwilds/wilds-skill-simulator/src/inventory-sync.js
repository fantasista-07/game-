'use strict';

window.wildsInventorySync = (() => {
  const entriesFor = (jewels, pages) => [
    ...Object.entries(jewels).map(([id, quantity]) => ({entry_key: `jewel:${id}`, quantity})),
    ...pages.map(page => ({entry_key: `page:${page}`, quantity: 1})),
  ];

  function mount({apply, getLocal, applyUserData, getUserData}) {
    const byId = id => document.getElementById(id);
    const status = byId('inventory-sync-status');
    const login = byId('inventory-sync-login');
    const logout = byId('inventory-sync-logout');
    const refresh = byId('inventory-sync-refresh');
    const migrate = byId('inventory-sync-import');
    const config = window.wildsSyncConfig;
    let client;
    let user;
    let busy = false;

    function updateControls() {
      login.hidden = !!user;
      login.disabled = !client || busy;
      for (const button of [logout, refresh, migrate]) {
        button.hidden = !user;
        button.disabled = busy;
      }
    }

    async function run(action) {
      if (busy) throw new Error('Sync busy');
      busy = true;
      updateControls();
      try {
        return await action();
      } finally {
        busy = false;
        updateControls();
      }
    }

    async function pull() {
      const current = user;
      if (!current) return;
      const {data, error} = await client.from('wilds_inventory').select('entry_key,quantity').eq('owner_id', current.id);
      if (error) throw error;
      if (user?.id !== current.id) return;
      const jewels = {};
      const pages = [];
      for (const {entry_key: key, quantity} of data) {
        if (key.startsWith('jewel:')) jewels[key.slice(6)] = quantity;
        if (key.startsWith('page:')) pages.push(key.slice(5));
      }
      apply(jewels, pages);
      await pullUserData().catch(e => console.warn('[wilds] pullUserData failed:', e));
      status.textContent = 'Googleアカウントのデータを同期しました。';
    }

    async function pullUserData() {
      if (!user || !applyUserData) return;
      const {data, error} = await client.from('wilds_userdata')
        .select('data_key,json_value').eq('owner_id', user.id);
      if (error) throw error;
      const result = {};
      for (const {data_key, json_value} of data) result[data_key] = json_value;
      applyUserData(result);
    }

    async function pushUserData(key, value) {
      const {error} = await client.from('wilds_userdata').upsert(
        {owner_id: user.id, data_key: key, json_value: value, updated_at: new Date().toISOString()},
        {onConflict: 'owner_id,data_key'}
      );
      if (error) throw error;
    }

    async function push(jewels, pages, ignoreDuplicates = false) {
      const rows = entriesFor(jewels, pages).map(entry => ({...entry, owner_id: user.id}));
      if (!rows.length) return;
      const {error} = await client.from('wilds_inventory').upsert(rows, {
        onConflict: 'owner_id,entry_key', ignoreDuplicates,
      });
      if (error) throw error;
    }

    function report() {
      status.textContent = '同期できませんでした。通信状態を確認して再試行してください。';
    }

    const sync = () => { if (user && !busy) run(pull).catch(report); };
    refresh.onclick = sync;
    window.addEventListener('focus', sync);
    login.onclick = () => run(async () => {
      const {error} = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {redirectTo: location.origin + location.pathname},
      });
      if (error) throw error;
    }).catch(report);
    logout.onclick = () => run(async () => {
      const {error} = await client.auth.signOut({scope: 'local'});
      if (error) throw error;
    }).catch(report);
    migrate.onclick = () => {
      if (!user) return;
      run(async () => {
        const {jewels, pages} = getLocal();
        await push(jewels, pages, true);
        if (getUserData) {
          const userData = getUserData();
          for (const [key, value] of Object.entries(userData)) {
            if (value != null) await pushUserData(key, value).catch(e => console.warn(`[wilds] pushUserData(${key}) failed:`, e));
          }
        }
        await pull();
      }).catch(report);
    };

    if (!config?.url || !config.publishableKey || location.protocol !== 'https:') {
      status.textContent = 'Google同期は、公開版に接続先を設定すると利用できます。';
      updateControls();
    } else {
      import('https://esm.sh/@supabase/supabase-js@2').then(({createClient}) => {
        client = createClient(config.url, config.publishableKey, {auth: {flowType: 'pkce'}});
        client.auth.onAuthStateChange((event, session) => {
          const next = session?.user;
          if (next?.id === user?.id && event !== 'INITIAL_SESSION') return;
          user = next;
          const local = getLocal();
          apply(user ? {} : local.jewels, user ? [] : local.pages);
          status.textContent = user ? 'アカウントの所持数を取得中…' : 'このブラウザに保存しています。';
          updateControls();
          if (user) setTimeout(sync, 0);
        });
        updateControls();
      }).catch(report);
    }

    return {
      active: () => !!user,
      isBusy: () => busy,
      async saveUserData(key, value) {
        if (!user) return false;
        await run(() => pushUserData(key, value));
        return true;
      },
      async save(jewels, pages) {
        if (!user) return false;
        await run(async () => {
          await push(jewels, pages);
          await pull();
        });
        return true;
      },
      async resetJewels(jewels) {
        if (!user) return false;
        await run(async () => {
          const ids = Object.keys(jewels || {});
          if (ids.length) {
            const rows = ids.map(id => ({owner_id: user.id, entry_key: `jewel:${id}`, quantity: 0}));
            const {error} = await client.from('wilds_inventory').upsert(rows, {onConflict: 'owner_id,entry_key'});
            if (error) throw error;
          }
          apply({}, []);
          status.textContent = '装飾品データを全て削除しました。';
        });
        return true;
      },
    };
  }
  return {mount, entriesFor};
})();
