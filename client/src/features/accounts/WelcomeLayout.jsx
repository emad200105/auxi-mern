import { StudyDesk } from './StudyDesk.jsx';

// The pages for people who are not logged in: two parts side by side on wide
// screens, and only a small header above the form on phones.
export function WelcomeLayout({ title, children }) {
  return (
    <div className="flex min-h-dvh max-desk:flex-col">
      <header className="border-ink bg-yellow max-desk:flex max-desk:flex-wrap max-desk:items-baseline max-desk:gap-x-3 max-desk:border-b-2 max-desk:px-4 max-desk:py-2.5 desk:flex desk:w-[45%] desk:flex-col desk:border-r-2 desk:p-[clamp(2rem,4vw,3.5rem)]">
        <p className="text-[28px] leading-tight font-extrabold desk:text-[56px]">Auxi</p>
        <p className="desk:mt-2 desk:max-w-[22ch] desk:text-2xl desk:leading-snug desk:text-balance">
          One calm place for your studies.
        </p>
        <div className="mt-auto pt-8 max-desk:hidden">
          <StudyDesk />
        </div>
      </header>

      <main
        tabIndex={-1}
        className="flex min-w-0 flex-1 justify-center px-4 pt-6 pb-10 desk:items-center desk:p-10"
      >
        <div className="flex w-full max-w-100 flex-col gap-5">
          <h1 className="text-[32px] leading-[1.1] font-extrabold desk:text-[38px]">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
