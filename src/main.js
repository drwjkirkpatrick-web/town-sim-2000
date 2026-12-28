// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
const boot = document.querySelector('#boot');
if (boot) boot.querySelector('p').textContent = 'Ready for the first survey.';
console.info('Town Sim 2000 booted');
