import { useParams } from 'react-router';
import { Loaded } from '../../components/Loaded.jsx';
import { PageHeading } from '../../components/PageHeading.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { TextLink } from '../../components/TextLink.jsx';
import { usePageTitle } from '../../lib/usePageTitle.js';
import { ChatList } from './ChatList.jsx';
import { Conversation } from './Conversation.jsx';
import { useChat } from './useChats.js';

export function ChatsPage() {
  usePageTitle('Chat');
  return (
    <>
      <PageHeading>Chat</PageHeading>
      <div className="max-w-170">
        <ChatList />
      </div>
    </>
  );
}

// On a phone only the conversation, and on a wider screen the list beside it.
export function ChatPage() {
  const { personId } = useParams();
  const query = useChat(personId);
  usePageTitle(query.data ? `Chat with ${query.data.pages[0].person.name}` : 'Chat');
  const isGone = ['not_found', 'yourself'].includes(query.error?.code);

  return (
    <div className="grid items-start gap-5.5 desk:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section aria-labelledby="all-chats" className="flex min-w-0 flex-col gap-3 max-desk:hidden">
        <h2 id="all-chats" className="text-xl font-bold">
          Chats
        </h2>
        <ChatList openId={personId} />
      </section>
      {isGone ? (
        <div className="flex flex-col gap-4">
          <PageHeading>Chat</PageHeading>
          <StatusMessage kind="empty">You can't chat with this person.</StatusMessage>
          <TextLink to="/chat">All chats</TextLink>
        </div>
      ) : (
        <Loaded query={query} loading="Getting the messages">
          {() => <Conversation key={personId} query={query} />}
        </Loaded>
      )}
    </div>
  );
}
