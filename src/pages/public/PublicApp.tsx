import { BrowserRouter, Routes, Route } from "react-router-dom";
import { VivaSenseHome, VivaSenseWeekly, VivaSenseWeeklyEpisode, VivaSensePlatform, VivaSenseValidation, VivaSenseCommunity, VivaSenseResearch, VivaSenseCollaborate } from "./VivaSensePublic";
import { EPISODE_01, WEEKLY_ARCHIVE, COLLABORATE_PATH } from "./weeklyContent";

// The public site does not initialise Supabase or download the analysis engine.
// Workspace actions intentionally use regular links to enter the existing app.
export default function PublicApp() {
  return <BrowserRouter><Routes>
    <Route path="/" element={<VivaSenseHome />} />
    <Route path="/platform" element={<VivaSensePlatform />} />
    <Route path="/validation" element={<VivaSenseValidation />} />
    <Route path="/community" element={<VivaSenseCommunity />} />
    <Route path="/research" element={<VivaSenseResearch />} />
    <Route path={COLLABORATE_PATH} element={<VivaSenseCollaborate />} />
    <Route path={WEEKLY_ARCHIVE} element={<VivaSenseWeekly />} />
    <Route path={EPISODE_01} element={<VivaSenseWeeklyEpisode />} />
  </Routes></BrowserRouter>;
}
