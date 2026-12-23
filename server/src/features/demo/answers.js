import { randomUUID } from 'node:crypto';
import { tidyUp } from '../../shared/tidyUp.js';
import { findUser } from '../accounts/accounts.service.js';
import { User } from '../accounts/user.model.js';
import { Message } from '../chat/chat.models.js';
import { sendMessage } from '../chat/chat.service.js';

const answers = [
  'Good idea! I only answer by myself because this is a demo, but the message really came live.',
  'Same here. Shall we meet in the library before the exam?',
  'I just finished a 25 minute timer. How far are you?',
  'Thanks, that helps. I will add it to my flashcards.',
  'Ha, true! Back to studying now.',
];

// The made-up people in a demo answer after a moment, so a visitor sees the live chat work.
export function answerLater(visitor, contactId, locals) {
  const timer = setTimeout(
    () => tidyUp(() => answer(visitor._id, contactId, locals.live)),
    locals.config.demoAnswerMs,
  );
  // Must not keep the server from stopping.
  timer.unref();
}

async function answer(visitorId, contactId, live) {
  // Either may be gone by now.
  const visitor = await findUser(visitorId);
  if (!visitor) return;
  const contact = await User.findOne({ _id: contactId, space: visitor.space, isDemoContact: true });
  if (!contact) return;
  const count = await Message.countDocuments({ from: visitor._id, to: contact._id });
  const text = answers[(count + answers.length - 1) % answers.length];
  try {
    await sendMessage(contact, visitor._id, { text, clientId: randomUUID() }, live);
  } catch (error) {
    // The visitor has blocked this contact meanwhile.
    if (error.code !== 'not_found') throw error;
  }
}
