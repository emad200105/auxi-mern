import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Dialog } from '../../components/Dialog.jsx';
import { counted } from '../../lib/counted.js';
import { Byline, ChangeButtons } from './Written.jsx';

function PostPicture({ post, isLarge }) {
  const [isOpen, setIsOpen] = useState(false);
  const alt = `Picture by ${post.author.name}`;
  return (
    <>
      <button
        type="button"
        aria-label={`Show larger: ${alt}`}
        onClick={() => setIsOpen(true)}
        className="w-fit max-w-full cursor-zoom-in rounded-desk"
      >
        <img
          src={post.pictureUrl}
          alt={alt}
          loading="lazy"
          className={`${isLarge ? 'max-h-[70dvh]' : 'max-h-96'} max-w-full rounded-desk border-2 border-ink`}
        />
      </button>
      {isOpen && (
        <Dialog open isWide title={alt} onClose={() => setIsOpen(false)}>
          <img src={post.pictureUrl} alt={alt} className="mx-auto max-h-[75dvh] max-w-full rounded-desk" />
        </Dialog>
      )}
    </>
  );
}

// `isOpen` is for the post's own page, which needs no link to itself.
export function PostCard({ post, isOpen, onDeleted }) {
  return (
    <article
      aria-label={`Post by ${post.author.name}`}
      className="flex min-w-0 flex-col gap-3.5 rounded-desk border-2 border-ink p-4 desk:p-5.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Byline item={post} />
        {post.isOwn && (
          <ChangeButtons
            what="post"
            address={`/posts/${post.id}`}
            item={post}
            mayChange
            mayDelete
            onDeleted={onDeleted}
          />
        )}
      </div>
      {post.text && <p className="text-lg wrap-anywhere whitespace-pre-wrap">{post.text}</p>}
      {post.pictureUrl && <PostPicture post={post} isLarge={isOpen} />}
      {!isOpen && (
        <Link
          to={`/feed/${post.id}`}
          className="-mb-2 flex min-h-11 w-fit items-center gap-2 rounded-desk pr-2 font-semibold hover:bg-grey"
        >
          <MessageCircle aria-hidden="true" size={20} />
          {post.commentCount > 0 ? counted(post.commentCount, 'comment') : 'Comment'}
        </Link>
      )}
    </article>
  );
}
