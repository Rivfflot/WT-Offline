/** The window background: the art read from the game copy, or the launcher's own drawing. */
export function Background({ artUrl }: { readonly artUrl: string | null }) {
  return (
    <>
      <div
        className={artUrl ? 'background' : 'background background-drawn'}
        style={artUrl ? { backgroundImage: `url("${artUrl}")` } : undefined}
        aria-hidden="true"
      />
      <div className="background-stripes" aria-hidden="true" />
      <div className="background-dim" aria-hidden="true" />
    </>
  );
}
