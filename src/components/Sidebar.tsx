import type { Page } from "../App";

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

const navItems: { page: Page; label: string; icon: string; desc: string }[] = [
  {
    page: "live-analysis",
    label: "Live Analysis",
    icon: "⚡",
    desc: "Upload & Extract",
  },
  {
    page: "comparative",
    label: "Comparative",
    icon: "⚖",
    desc: "Dual-View Sync",
  },
  {
    page: "report",
    label: "Report",
    icon: "📊",
    desc: "Performance Scorecard",
  },
];

export default function Sidebar({ currentPage, onNavigate }: SidebarProps) {
  return (
    <aside className="w-64 min-h-screen bg-sidebar flex flex-col border-r border-sidebar-border">
      {/* Logo / Brand */}
      <div className="px-5 pt-7 pb-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3 mb-1">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-lg"
            style={{ background: "rgba(212,175,55,0.15)", border: "1px solid rgba(212,175,55,0.35)" }}
          >
            🪷
          </div>
          <div>
            <h1 className="text-lg font-bold gradient-gold">NatyaAkka</h1>
            <p className="text-[10px] text-muted-foreground tracking-widest uppercase">
              Your Personal Buddy
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground px-3 mb-3">
          Analysis Modules
        </p>
        {navItems.map((item) => (
          <button
            key={item.page}
            onClick={() => onNavigate(item.page)}
            className={`sidebar-nav-item w-full flex items-center gap-3 px-3 py-3 rounded-lg text-left ${currentPage === item.page ? "active" : ""
              }`}
          >
            <span className="text-base w-6 text-center">{item.icon}</span>
            <div>
              <p
                className={`text-sm font-semibold leading-tight ${currentPage === item.page ? "gold-text" : "text-sidebar-foreground"
                  }`}
              >
                {item.label}
              </p>
              <p className="text-[11px] text-muted-foreground">{item.desc}</p>
            </div>
          </button>
        ))}
      </nav>

      {/* Info panel */}
      <div className="px-4 py-4 border-t border-sidebar-border">
        <div
          className="rounded-lg p-3 mb-3"
          style={{ background: "rgba(0,206,209,0.08)", border: "1px solid rgba(0,206,209,0.2)" }}
        >
          <p className="text-[11px] teal-text font-semibold mb-1">Landmarks Tracked</p>
          <div className="grid grid-cols-3 gap-1">
            {["33 Pose", "468 Face", "42 Hand"].map((s) => (
              <span
                key={s}
                className="text-[10px] text-center bg-black/30 rounded px-1 py-0.5 text-muted-foreground"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground text-center leading-relaxed">
          Created by{" "}
          <span className="gold-text font-medium">Harshini Babu</span>
        </p>
      </div>
    </aside>
  );
}
