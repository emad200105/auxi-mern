// `size="small"` is for a heading inside something else, such as the name above a chat.
export function PageHeading({ size = 'large', children }) {
  const look = size === 'small' ? 'text-xl' : 'text-[32px] desk:text-[38px]';
  return (
    <h1 className={`min-w-0 leading-[1.1] font-extrabold wrap-anywhere ${look}`}>
      {children}
    </h1>
  );
}
