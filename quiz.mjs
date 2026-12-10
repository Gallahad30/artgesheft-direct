import { composeLead, telegramDraft } from './lead.mjs?v=draft-spaces';
import { reportGoal } from './metrika.mjs';

const form = document.getElementById('diagnostic-form');
const steps = [...form.querySelectorAll('fieldset')];
const progress = [...document.querySelectorAll('.quiz-progress span')];
const counter = document.getElementById('quiz-counter');
const next = document.getElementById('quiz-next');
const back = document.getElementById('quiz-back');
const result = document.getElementById('quiz-result');
const draft = document.getElementById('quiz-draft');
const draftFallback = draft.closest('details');
const copyStatus = document.getElementById('quiz-copy-status');
const telegram = document.getElementById('quiz-telegram');
const note = document.getElementById('quiz-note');
const answers = new Map();
const lastStep = steps.length - 1;
let stepIndex = 0;
let quizReported = false;

function showStep(index, moveFocus = true) {
  stepIndex = index;
  result.hidden = true;
  form.hidden = false;
  note.hidden = false;
  for (const [position, step] of steps.entries()) {
    step.hidden = position !== index;
    step.disabled = step.hidden;
    progress[position].classList.toggle('current', position <= index);
  }
  counter.textContent = `0${index + 1} / 0${steps.length}`;
  back.hidden = index === 0;
  next.textContent = index === lastStep ? 'Подготовить заявку' : 'Далее';
  if (moveFocus) steps[index].querySelector('legend').focus();
}

function showDraft() {
  const message = composeLead(Object.fromEntries(answers));
  draft.value = message;
  draftFallback.open = false;
  copyStatus.textContent = '';
  telegram.href = telegramDraft(message);
  form.hidden = true;
  note.hidden = true;
  result.hidden = false;
  counter.textContent = 'Готово';
  result.querySelector('h3').focus();
  if (!quizReported) {
    reportGoal('quiz_complete');
    quizReported = true;
  }
}

async function copyDraft() {
  const message = draft.value;
  try {
    await navigator.clipboard.writeText(message);
    if (!result.hidden && draft.value === message) copyStatus.textContent = 'Заявка скопирована.';
  } catch {
    if (result.hidden || draft.value !== message) return;
    copyStatus.textContent = 'Скопируйте выделенный текст вручную.';
    draftFallback.open = true;
    draft.focus();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  for (const [name, value] of new FormData(form)) answers.set(name, value);
  if (stepIndex === lastStep) showDraft();
  else showStep(stepIndex + 1);
});

back.addEventListener('click', () => showStep(stepIndex - 1));
document.getElementById('quiz-edit').addEventListener('click', () => showStep(lastStep));
document.getElementById('quiz-copy').addEventListener('click', copyDraft);
draft.addEventListener('focus', () => draft.select());
showStep(0, false);
