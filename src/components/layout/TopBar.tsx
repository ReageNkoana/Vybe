import { Search, Sun, Moon, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { useVybeTheme } from "../../theme/VybeThemeProvider";

export default function TopBar() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const { resolvedTheme, setPreference } = useVybeTheme();
  const switchTo = resolvedTheme === "dark" ? "light" : "dark";
  const ThemeIcon = resolvedTheme === "dark" ? Sun : Moon;

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <header className="topbar">
      <form className="global-search" onSubmit={submitSearch}>
        <Search size={18} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search songs, artists, genres..." aria-label="Search music" />
        <kbd>⌘ K</kbd>
      </form>
      <div className="topbar-actions">
        <button className="icon-button theme-toggle-button" type="button" aria-label={`Switch to ${switchTo} mode`} title={`Switch to ${switchTo} mode`} onClick={() => setPreference(switchTo)}>
          <ThemeIcon size={18} />
        </button>
        <button className="profile-button" aria-label="Sign in" title="Sign in" onClick={() => navigate("/login")}><UserRound size={17} /></button>
      </div>
    </header>
  );
}
