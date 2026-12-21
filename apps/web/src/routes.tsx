import { createBrowserRouter } from "react-router-dom";
import { Layout } from "./components/Layout";
import { PasscodeGate } from "./components/PasscodeGate";
import { ComingSoon } from "./pages/ComingSoon";
import { Audience } from "./pages/Audience";
import { DevRealtime } from "./pages/DevRealtime";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { Rehearse } from "./pages/Rehearse";

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        element: <PasscodeGate />,
        children: [
          { path: "/", element: <Home /> },
          { path: "/p/:id/rehearse", element: <Rehearse /> },
          { path: "/p/:id/live", element: <ComingSoon title="Go live" /> },
          { path: "/dev/realtime", element: <DevRealtime /> },
        ],
      },
      { path: "/r/:roomCode", element: <Audience /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);
