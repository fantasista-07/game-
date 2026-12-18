const recipeFilters = document.querySelector('#recipe-filters');
const purposeButtons = recipeFilters.querySelectorAll('button[data-purpose]');
const recipes = document.querySelectorAll('#recipes article[data-purpose]');

for (const button of purposeButtons) {
  button.addEventListener('click', () => {
    const purpose = button.dataset.purpose;
    for (const choice of purposeButtons) {
      choice.setAttribute('aria-pressed', String(choice === button));
    }
    for (const recipe of recipes) {
      recipe.hidden = purpose !== 'all' && recipe.dataset.purpose !== purpose;
    }
  });
}

recipeFilters.hidden = false;
