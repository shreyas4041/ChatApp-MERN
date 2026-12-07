import React, { useState } from "react";
import { Check, Search } from "lucide-react";
import { Avatar, Input, cn } from "../ui";

// Tick-list of people, with a search box. `selected` is a list of user ids.
const PeoplePicker = ({ people, selected, onToggle, empty, listClassName }) => {
  const [term, setTerm] = useState("");
  const needle = term.trim().toLowerCase();
  const matches = people.filter((person) =>
    `${person.username} ${person.firstName || ""} ${person.lastName || ""}`.toLowerCase().includes(needle),
  );

  if (people.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line px-4 py-4 text-sm text-muted">{empty}</p>;
  }

  return (
    <>
      <Input
        placeholder="Search people"
        aria-label="Search people"
        startIcon={<Search size={17} />}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        // Enter in the search box must not submit the surrounding form.
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        wrapperClassName="mb-2"
      />
      {matches.length === 0 && <p className="py-3 text-sm text-muted">Nobody matches your search.</p>}
      <ul className={cn("scroll-thin -mx-2 flex flex-col", listClassName)}>
        {matches.map((person) => {
          const checked = selected.includes(person._id);
          return (
            <li key={person._id}>
              <button
                type="button"
                aria-pressed={checked}
                onClick={() => onToggle(person._id)}
                className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-elevated"
              >
                <Avatar src={person.avatar} name={person.username} size={36} />
                <span className="flex-1 truncate font-medium text-ink">{person.username}</span>
                <span
                  className={cn(
                    "grid h-6 w-6 place-items-center rounded-full border-2 transition",
                    checked ? "border-accent bg-accent text-on-accent" : "border-line",
                  )}
                >
                  {checked && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
};

export default PeoplePicker;
