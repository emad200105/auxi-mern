import { AppError, found } from '../../shared/errors.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { Task } from './task.model.js';

const maxOpenTasks = 1000;
const listedDoneTasks = 50;

const toTask = (task) => ({
  id: String(task._id),
  title: task.title,
  dueDay: task.dueDay,
  urgent: task.urgent,
  important: task.important,
  done: task.doneAt !== null,
});

// Days are texts that sort in the right order; tasks without one come last.
const byDay = (a, b) => (a.dueDay ?? '9999').localeCompare(b.dueDay ?? '9999');

export async function listTasks(user) {
  const owner = user._id;
  const [open, done] = await Promise.all([
    Task.find({ owner, doneAt: null }).sort({ createdAt: 1, _id: 1 }),
    Task.find({ owner, doneAt: { $ne: null } }).sort({ doneAt: -1, _id: -1 }).limit(listedDoneTasks),
  ]);
  return [...open.toSorted(byDay), ...done].map(toTask);
}

async function checkRoom(owner) {
  if ((await Task.countDocuments({ owner, doneAt: null })) >= maxOpenTasks) {
    throw new AppError(400, 'too_many_tasks', 'You can have up to 1,000 open tasks.');
  }
}

export async function addTask(user, task) {
  await checkRoom(user._id);
  return toTask(await Task.create({ ...task, owner: user._id }));
}

export async function changeTask(user, taskId, { done, ...changes }) {
  if (done !== undefined) changes.doneAt = done ? new Date() : null;
  const owned = { _id: taskId, owner: user._id };
  return toTask(found(await Task.findOneAndUpdate(owned, changes, { returnDocument: 'after' })));
}

export async function deleteTask(user, taskId) {
  found(await Task.findOneAndDelete({ _id: taskId, owner: user._id }));
}

onAccountDelete('tasks', (owner) => Task.deleteMany({ owner }));
