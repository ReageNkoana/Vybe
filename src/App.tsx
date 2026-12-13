import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import HomePage from "./pages/Home/HomePage";
import GenrePage from "./pages/Genres/GenrePage";
import SearchPage from "./pages/Search/SearchPage";
import DiscoverPage from "./pages/Discover/DiscoverPage";
import KaraokePage from "./pages/Karaoke/KaraokePage";
import PreparePage from "./pages/Karaoke/PreparePage";
import SongLibraryPage from "./pages/Library/SongLibraryPage";
import PartySetupPage from "./pages/Karaoke/PartySetupPage";
import AuthPage from "./pages/AuthPage";
import SettingsPage from "./pages/SettingsPage";
import MiniPlayer from "./components/player/MiniPlayer";

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
      <Route path="/prepare" element={<PreparePage />} />
      <Route path="/karaoke" element={<PartySetupPage />} />
      <Route path="/karaoke/stage" element={<KaraokePage />} />
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/genre/:genreName" element={<GenrePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/library" element={<SongLibraryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <MiniPlayer />
    </>
  );
}
