import { AppError, found } from '../../shared/errors.js';
import { containing } from '../../shared/text.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { awardPoints } from '../points/points.service.js';
import { Note } from './note.model.js';

const maxNotes = 1000;
const partSize = 50;
const excerptLength = 200;

const toNote = (note) => ({
  id: String(note._id),
  title: note.title,
  text: note.text,
  shared: note.shared,
  editedAt: note.editedAt,
});

// For lists, where the whole text would be a lot.
function toListedNote({ text, ...note }) {
  return { ...note, excerpt: text.slice(0, excerptLength) };
}

export function listNotes(user, { search, skip }) {
  const wanted = { owner: user._id };
  if (search) wanted.$or = [{ title: containing(search) }, { text: containing(search) }];
  return listPart(wanted, skip);
}

// For followers. Whether someone may read them is decided in people.service.js.
export function listSharedNotes(owner, skip) {
  return listPart({ owner, shared: true }, skip);
}

export async function openSharedNote(owner, noteId) {
  return toNote(found(await Note.findOne({ _id: noteId, owner, shared: true })));
}

async function listPart(wanted, skip) {
  const [notes, count] = await Promise.all([
    Note.find(wanted).sort({ editedAt: -1, _id: -1 }).skip(skip).limit(partSize),
    Note.countDocuments(wanted),
  ]);
  return { notes: notes.map((note) => toListedNote(toNote(note))), count };
}

export async function addNote(user, { title, text, shared }) {
  if ((await Note.countDocuments({ owner: user._id })) >= maxNotes) {
    throw new AppError(400, 'too_many_notes', 'You can have up to 1,000 notes.');
  }
  const note = await Note.create({ owner: user._id, title, text, shared });
  return { note: toNote(note), earned: await awardPoints(user, 'note', note._id) };
}

export async function openNote(user, noteId) {
  return toNote(found(await Note.findOne({ _id: noteId, owner: user._id })));
}

export async function changeNote(user, noteId, changes) {
  const isEdit = 'title' in changes || 'text' in changes;
  const note = await Note.findOneAndUpdate(
    { _id: noteId, owner: user._id },
    isEdit ? { ...changes, editedAt: new Date() } : changes,
    { returnDocument: 'after' },
  );
  return toNote(found(note));
}

export async function deleteNote(user, noteId) {
  found(await Note.findOneAndDelete({ _id: noteId, owner: user._id }));
}

onAccountDelete('notes', (owner) => Note.deleteMany({ owner }));
