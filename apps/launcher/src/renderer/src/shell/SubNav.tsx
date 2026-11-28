interface SubNavProps<S extends string> {
  readonly sections: readonly S[];
  readonly active: S;
  readonly label: (section: S) => string;
  readonly onSelect: (section: S) => void;
}

/** The section list of a page, in the side panel. */
export function SubNav<S extends string>({ sections, active, label, onSelect }: SubNavProps<S>) {
  return (
    <ul className="subnav">
      {sections.map((section) => (
        <li key={section}>
          <button type="button" className={section === active ? 'active' : undefined} onClick={() => onSelect(section)}>
            {label(section)}
          </button>
        </li>
      ))}
    </ul>
  );
}
