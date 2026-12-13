import { Compass, Home, Library, Mic2, Settings, PartyPopper } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";

const primaryLinks = [
  { label: "Home", to: "/", icon: Home },
  { label: "Discover", to: "/discover", icon: Compass },
  { label: "Song Library", to: "/library", icon: Library },
];

export default function Sidebar() {
  const navigate = useNavigate();
  return <aside className="sidebar">
    <NavLink to="/" className="brand"><span className="brand-mark"><Mic2 size={19}/></span><span>vybe<span className="brand-period">.</span></span></NavLink>
    <div className="nav-group"><span className="nav-label">DISCOVER</span>{primaryLinks.map(({label,to,icon:Icon})=><NavLink key={label} to={to} end={to==="/"} className={({isActive})=>`nav-link ${isActive&&to==="/"?"active":""}`}><Icon size={18}/><span>{label}</span></NavLink>)}</div>
    <div className="nav-group"><span className="nav-label">PLAY</span><button className="nav-link" type="button" onClick={()=>navigate("/karaoke")}><PartyPopper size={18}/><span>Karaoke</span></button></div>
    <div className="sidebar-bottom"><NavLink to="/settings" className="nav-link"><Settings size={18}/><span>Settings</span></NavLink><div className="sidebar-promo"><div className="promo-orb"/><strong>Your stage awaits.</strong><span>Pick a song. Find your voice.</span></div></div>
  </aside>;
}
