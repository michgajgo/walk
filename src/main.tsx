import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { routes } from "./routes";
import Home from "./pages/Home";
import "./styles.css";

class StartupBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main style={{minHeight:"100vh",background:"#161b16",color:"#eef0df",padding:"24px"}}><h1>그저 직진</h1><p>화면을 여는 중 오류가 발생했습니다.</p><button onClick={() => location.reload()}>다시 열기</button></main>;
    return this.props.children;
  }
}
const isPages = location.hostname.endsWith(".github.io");
const root = createRoot(document.getElementById("root")!);
if (isPages) {
  // The Pages version has one public screen; no router basename or history dependency.
  root.render(<StartupBoundary><Home /></StartupBoundary>);
} else {
  const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL });
  (window as any).__baze = { ...(window as any).__baze, routes: router.routes };
  root.render(<StrictMode><StartupBoundary><RouterProvider router={router} /></StartupBoundary></StrictMode>);
}
