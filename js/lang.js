// The short words of praise and the fixed phrases of the page, in the language that is being learned.
import { course } from '../data/index.js'

export const COURSES = { de: { name: 'German', own: 'Deutsch' }, mk: { name: 'Macedonian', own: 'Македонски' } }
const TEXT = {
  de: {
    morning: 'Guten Morgen', day: 'Guten Tag', evening: 'Guten Abend', nice: 'Schön!', wellDone: 'Gut gemacht!', lessonDone: 'Lektion geschafft!', veryGood: 'Sehr gut!', done: 'Geschafft!',
    right: 'Richtig!', true: 'richtig', false: 'falsch', trueOrFalse: 'Richtig oder falsch? (true or false)', perfect: 'Perfekt!', excellent: 'Ausgezeichnet!', good: 'Gut!', doneToday: 'Geschafft für heute!', super: 'Super!',
    passed: 'Bestanden!', notPassed: 'Noch nicht bestanden', keepGoing: 'Weiter so!', knewAll: 'Alles gewusst!', record: 'Neuer Rekord!', timeUp: 'Zeit ist um!', write: 'Schreib auf Deutsch …', hello: 'Hallo!',
    game: 'der, die, das', gameTitle: 'der, die oder das?',
  },
  mk: {
    morning: 'Добро утро', day: 'Добар ден', evening: 'Добра вечер', nice: 'Прекрасно!', wellDone: 'Браво!', lessonDone: 'Лекцијата е завршена!', veryGood: 'Многу добро!', done: 'Готово!',
    right: 'Точно!', true: 'точно', false: 'неточно', trueOrFalse: 'Точно или неточно? (true or false)', perfect: 'Совршено!', excellent: 'Одлично!', good: 'Добро!', doneToday: 'Готово за денес!', super: 'Супер!',
    passed: 'Тестот е положен!', notPassed: 'Тестот сѐ уште не е положен', keepGoing: 'Продолжи така!', knewAll: 'Ги знаеш сите!', record: 'Нов рекорд!', timeUp: 'Времето истече!', write: 'Пиши на македонски …', hello: 'Здраво!',
    game: 'еден, една, едно', gameTitle: 'еден, една или едно?',
  },
}
export const t = key => TEXT[course][key]
export const lang = () => course
export const langName = (id = course) => COURSES[id].name
export const talkAbout = topic => (course === 'mk' ? `Ајде да зборуваме на темата „${topic}“. Почни ти.` : `Lass uns über das Thema „${topic}“ sprechen. Du fängst an.`)
// A level's name with its language where both courses are listed together
export const levelLabel = level => (level.course === 'mk' ? `Macedonian ${level.name}` : level.name)
