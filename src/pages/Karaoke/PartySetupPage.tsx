import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Music2, Plus, Search, Trash2, Users, X, Play, Mic2 } from 'lucide-react';
import { getMediaUrl, readPersonalSongs, type PersonalSong } from '../../lib/personalMusic';

type Player={id:string;name:string;songId?:string;songTitle?:string;songArtist?:string;songCount?:number;scoreEnabled:boolean};
type Request={id:string;playerName:string;title:string;artist:string;sourceUrl:string;sourceType:'youtube'|'audio'|'video'|'upload';mediaType?:'audio'|'video';mediaUrl?:string;lyricsText:string;scoreEnabled:boolean};
const PLAYERS='vybe-karaoke-session-v1', QUEUE='vybe-party-queue-v1';
export default function PartySetupPage(){
 const navigate=useNavigate();const [players,setPlayers]=useState<Player[]>([]);const [name,setName]=useState('');const [library]=useState<PersonalSong[]>(readPersonalSongs);const [editing,setEditing]=useState<string|null>(null);const [search,setSearch]=useState('');const [score,setScore]=useState(true);const [error,setError]=useState('');const [saving,setSaving]=useState(false);useEffect(()=>{localStorage.setItem(QUEUE,'[]');},[]);
 function addPlayer(){const n=name.trim();if(!n)return;if(players.some(p=>p.name.toLowerCase()===n.toLowerCase())){setError('That player is already in this session.');return;}setPlayers([...players,{id:`p-${Date.now()}`,name:n,scoreEnabled:true}]);setName('');setError('');}
 function openSong(p:Player){setSelectedSongs([]);setEditing(p.id);setScore(p.scoreEnabled);setError('');}
 const [selectedSongs,setSelectedSongs]=useState<string[]>([]);
 async function saveSelection(){
  const player=players.find(p=>p.id===editing); if(!player)return;
  if(!selectedSongs.length){setError('Select at least one song.');return;}
  setSaving(true); setError('');
  try {
   const existing=JSON.parse(localStorage.getItem(QUEUE)||'[]') as Request[];
   const additions:Request[]=[];
   for(const id of selectedSongs){
    const song=library.find(s=>s.id===id); if(!song)continue;
    let sourceUrl=''; let sourceType:Request['sourceType']='youtube'; let mediaType:Request['mediaType']=song.mediaKind; let mediaUrl:string|undefined;
    if(song.sourceType==='youtube'){sourceUrl=song.youtubeUrl||'';sourceType='youtube';}
    else if(song.sourceType==='url'){sourceUrl=song.sourceUrl||'';sourceType=song.mediaKind==='video'?'video':'audio';}
    else {mediaUrl=await getMediaUrl(song.id);sourceType='upload';}
    if(!sourceUrl&&!mediaUrl)continue;
    if(existing.some(q=>q.playerName===player.name&&q.id===song.id)||additions.some(q=>q.id===song.id&&q.playerName===player.name))continue;
    additions.push({id:song.id,playerName:player.name,title:song.title,artist:song.artist,sourceUrl,sourceType,mediaType,mediaUrl,lyricsText:song.lyricsText||'',scoreEnabled:score});
   }
   if(!additions.length){setError('Those songs are already assigned or do not have playable media.');setSaving(false);return;}
   const updated=[...existing,...additions];localStorage.setItem(QUEUE,JSON.stringify(updated));
   setPlayers(list=>list.map(p=>p.id===player.id?{...p,songCount:updated.filter(q=>q.playerName===player.name).length,scoreEnabled:score}:p));
   setSelectedSongs([]);setSaving(false);setEditing(null);
  } catch {setError('Could not add the selected songs. Please try again.');setSaving(false);}
 }
 function start(){const queue=JSON.parse(localStorage.getItem(QUEUE)||'[]') as Request[];const ready=players.filter(p=>queue.some(q=>q.playerName===p.name));if(!ready.length){setError('Add at least one song to a player first.');return;}const groups=ready.map(p=>queue.filter(q=>q.playerName===p.name));const roundRobin:Request[]=[];for(let i=0;i<Math.max(...groups.map(g=>g.length));i++)for(const group of groups)if(group[i])roundRobin.push(group[i]);localStorage.setItem(PLAYERS,JSON.stringify(ready.map(p=>({id:p.id,name:p.name,scores:[]}))));localStorage.setItem(QUEUE,JSON.stringify(roundRobin));navigate('/karaoke/stage');}
 return <main className="party-setup-page"><header className="party-setup-header"><button onClick={()=>navigate('/')}><ArrowLeft size={17}/> Back</button><div><span className="eyebrow">VYBE PARTY MODE</span><h1>Set up your karaoke party</h1><p>Add your players, then give each person one or more songs. VYBE rotates turns between players.</p></div></header>
  <section className="party-setup-add"><div className="party-setup-section-title"><div className="party-step-number">01</div><div><h2>Who's playing?</h2><p>Add everyone joining the session.</p></div></div><div className="party-add-player"><input value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addPlayer()} placeholder="Enter a player's name"/><button onClick={addPlayer}><Plus size={17}/> Add player</button></div></section>
  <section className="party-player-section"><div className="party-setup-section-title"><div className="party-step-number">02</div><div><h2>Build everyone's song lists</h2><p>Add as many songs as each player wants. VYBE will rotate turns so everyone sings before repeating.</p></div></div>{players.length?<div className="party-player-grid">{players.map((p0,i)=>{const p={...p0,songCount:p0.songCount??0};return<article className="party-player-card" key={p.id}><div className="party-player-avatar">{p.name.slice(0,1).toUpperCase()}</div><div className="party-player-info"><span>PLAYER {i+1}</span><h3>{p.name}</h3><p>{(p.songCount??0)?`${p.songCount} song${p.songCount===1?'':'s'} added`:p.songTitle||'No songs selected yet'}</p>{(p.songCount??0)>0&&<small><Check size={13}/> Ready to sing · round-robin turns</small>}</div><button className="party-player-choose" onClick={()=>openSong(p)}>{(p.songCount??0)?'Add more songs':'Add songs'}</button><button className="party-player-remove" title="Remove player" onClick={()=>setPlayers(players.filter(x=>x.id!==p.id))}><Trash2 size={16}/></button></article>})}</div>:<div className="party-no-players"><Users size={30}/><strong>No players added yet</strong><span>Add a name above to get started.</span></div>}</section>
  {error&&<p className="party-setup-error">{error}</p>}
  <footer className="party-setup-footer"><div><strong>{players.length} players</strong><span>{(JSON.parse(localStorage.getItem(QUEUE)||'[]') as Request[]).length} songs queued · round-robin order</span></div><button onClick={start} disabled={!players.some(p=>p.songCount || p.songTitle)}><Mic2 size={18}/> Start Karaoke <Play size={15} fill="currentColor"/></button></footer>
  {editing&&<div className="music-editor-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}><section className="party-song-picker"><header><div><span className="eyebrow">SONG SELECTION</span><h2>Add songs for {players.find(p=>p.id===editing)?.name}</h2></div><button onClick={()=>setEditing(null)}><X/></button></header><label className="personal-search party-song-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search Song Library"/></label><div className="party-song-library-list">{library.filter(s=>`${s.title} ${s.artist}`.toLowerCase().includes(search.toLowerCase())).map(s=><label key={s.id} className={`party-song-choice ${selectedSongs.includes(s.id)?'selected':''}`}><input type="checkbox" checked={selectedSongs.includes(s.id)} onChange={e=>setSelectedSongs(list=>e.target.checked?[...list,s.id]:list.filter(id=>id!==s.id))}/><span className="personal-song-art"><Music2/></span><span><b>{s.title}</b><small>{s.artist}</small></span><span className="party-song-source">{s.sourceType}</span></label>)}{!library.length&&<p className="party-no-library">Song Library is empty. Add songs to your library first.</p>}</div><div className="party-assigned-songs"><h3>Already added for this player</h3>{(JSON.parse(localStorage.getItem(QUEUE)||'[]') as Request[]).filter(item=>item.playerName===players.find(p=>p.id===editing)?.name).map(item=><div className="party-assigned-song" key={item.id}><span><b>{item.title}</b><small>{item.artist}</small></span></div>)}{!(JSON.parse(localStorage.getItem(QUEUE)||'[]') as Request[]).some(item=>item.playerName===players.find(p=>p.id===editing)?.name)&&<small>No songs added yet.</small>}</div><footer className="party-picker-footer"><span>{selectedSongs.length} song{selectedSongs.length===1?'':'s'} selected</span><button className="party-save-song" disabled={saving||!selectedSongs.length} onClick={()=>void saveSelection()}>{saving?'Adding…':`Add ${selectedSongs.length||''} selected song${selectedSongs.length===1?'':'s'}`}</button></footer></section></div>}
 </main>;
}




