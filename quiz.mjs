import { composeLead, telegramDraft } from './lead.mjs?v=customer-journey';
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
const progressKey = 'tochka-rosta:diagnostic-quiz:v1';
let stepIndex = 0;
let quizReported = false;

function saveProgress() {
  try {
    sessionStorage.setItem(progressKey, JSON.stringify({
      step: stepIndex,
      completed: !result.hidden,
      answers: Object.fromEntries(answers),
      quizReported,
    }));
  } catch {
    // The quiz still works when browser storage is unavailable.
  }
}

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
  if (moveFocus) {
    steps[index].querySelector('legend').focus();
    saveProgress();
  }
}

function showDraft(moveFocus = true, details = Object.fromEntries(answers)) {
  const message = composeLead(details);
  draft.value = message;
  draftFallback.open = false;
  copyStatus.textContent = '';
  telegram.href = telegramDraft(message);
  form.hidden = true;
  note.hidden = true;
  result.hidden = false;
  counter.textContent = 'Готово';
  if (!moveFocus) return;
  result.querySelector('h3').focus();
  if (!quizReported) {
    reportGoal('quiz_complete');
    quizReported = true;
  }
  saveProgress();
}

function firstUnansweredStep() {
  return steps.findIndex(step =>
    [...step.querySelectorAll('input[required]')].some(input => !answers.has(input.name)));
}

function restoreProgress() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(progressKey));
  } catch {
    // Start from the first question when a draft cannot be read.
  }
  if (!saved) {
    showStep(0, false);
    return;
  }

  for (const input of form.querySelectorAll('input[name]')) {
    const value = saved.answers?.[input.name];
    if (typeof value !== 'string') continue;
    if (input.type === 'radio') {
      input.checked = input.value === value;
      if (!input.checked) continue;
    } else {
      input.value = value;
    }
    answers.set(input.name, input.value);
  }

  const firstUnanswered = firstUnansweredStep();
  const savedStep = Number.isInteger(saved.step) && saved.step >= 0 && saved.step <= lastStep ? saved.step : 0;
  const restoredStep = firstUnanswered === -1 ? savedStep : Math.min(savedStep, firstUnanswered);
  quizReported = saved.quizReported === true;

  // Keep drafts already prepared with the previous questions available to send.
  const { stage, goal } = saved.answers ?? {};
  if (saved.completed === true && firstUnanswered !== -1 && typeof stage === 'string' && typeof goal === 'string') {
    showStep(lastStep, false);
    showDraft(false, { ...Object.fromEntries(answers), stage, goal });
    return;
  }

  showStep(restoredStep, false);
  if (saved.completed === true && restoredStep === lastStep) showDraft(false);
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

form.addEventListener('input', ({ target }) => {
  if (!target.name) return;
  answers.set(target.name, target.value);
  saveProgress();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  for (const [name, value] of new FormData(form)) answers.set(name, value);
  if (stepIndex === lastStep) showDraft();
  else showStep(stepIndex + 1);
});

back.addEventListener('click', () => showStep(stepIndex - 1));
document.getElementById('quiz-edit').addEventListener('click', () => {
  const unanswered = firstUnansweredStep();
  showStep(unanswered === -1 ? lastStep : unanswered);
});
document.getElementById('quiz-copy').addEventListener('click', copyDraft);
draft.addEventListener('focus', () => draft.select());
restoreProgress();
