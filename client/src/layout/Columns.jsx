// The main part of a page and something that goes with it: side by side on a wide screen,
// otherwise one below the other. With `isExtra` the side only fills a wide screen, so
// it is left out where it would end up below everything else.
export function Columns({ children, side, isExtra = false }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5.5 wide:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5.5">{children}</div>
      <div className={`flex min-w-0 flex-col gap-5.5 ${isExtra ? 'max-wide:hidden' : ''}`}>
        {side}
      </div>
    </div>
  );
}
