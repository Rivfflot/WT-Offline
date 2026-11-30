interface WordmarkProps {
  readonly className?: string;
}

/**
 * The WTOffline wordmark (from assets/wordmark.svg), rendered with currentColor so it stays
 * crisp white over the launcher's dark crimson title bar regardless of OS light/dark mode.
 */
export function Wordmark({ className }: WordmarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 396 206"
      className={className}
      role="img"
      aria-label="WTOffline"
    >
      <g fill="currentColor" fillRule="evenodd">
        <path d="M62 8H101L112 72L124 24H154L166 72L178 8H214L189 123H153L139 83L124 123H88ZM220 8H337V33L329 42H297V123H251V42H214V15Z" />
        <g>
          <path d="M13 60H53V68H22ZM31 74H53V82H40Z" />
          <path transform="translate(396) scale(-1 1)" d="M13 60H53V68H22ZM31 74H53V82H40Z" />
        </g>
        <g transform="translate(14 134)">
          <path transform="translate(0)" d="M9 0H48L57 9V55L48 64H9L0 55V9ZM17 12L14 15V49L17 52H40L43 49V15L40 12Z" />
          <path transform="translate(65)" d="M0 0H50V12H14V27H42V39H14V64H0Z" />
          <path transform="translate(123)" d="M0 0H50V12H14V27H42V39H14V64H0Z" />
          <path transform="translate(181)" d="M0 0H14V52H45V64H0Z" />
          <path transform="translate(234)" d="M0 0H14V64H0Z" />
          <path transform="translate(256)" d="M0 0H12L41 39V0H55V64H43L14 25V64H0Z" />
          <path transform="translate(319)" d="M0 0H49V12H14V26H43V38H14V52H49V64H0Z" />
        </g>
      </g>
    </svg>
  );
}
