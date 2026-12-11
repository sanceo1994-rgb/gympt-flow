import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DatabaseBadge } from "@/components/DatabaseBadge";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";

import appCss from "../styles.css?url";

const SupportFab = lazy(() => import("@/components/SupportFab").then((m) => ({ default: m.SupportFab })));

function FloatingTools() {
  const [mounted, setMounted] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  if (pathname.startsWith("/admin")) return null;
  return (
    <>
      <DatabaseBadge />
      <Suspense fallback={null}>
        <SupportFab />
      </Suspense>
    </>
  );
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "픽짐피티 PickGymPT — PT 일정 비서" },
      { name: "description", content: "운동은 선생님이, 일정은 픽짐피티가. 학생은 원하는 시간을 고르고, AI가 가장 많은 수업이 가능한 최적 시간표를 만들어드려요." },
      { name: "author", content: "PickGymPT" },
      { name: "theme-color", content: "#FF2D8D" },
      { name: "color-scheme", content: "only light" },
      { name: "supported-color-schemes", content: "light" },
      { property: "og:title", content: "픽짐피티 PickGymPT — PT 트레이너의 똑똑한 일정 비서" },
      { property: "og:description", content: "선착순이 아니라, 모두에게 더 잘 맞는 시간표." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/pickgympt-tab-transparent.png" },
      { rel: "shortcut icon", type: "image/png", href: "/pickgympt-tab-transparent.png" },
      { rel: "apple-touch-icon", sizes: "192x192", href: "/pickgympt-touch-transparent.png" },
      { rel: "preconnect", href: "https://cdn.jsdelivr.net" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AnalyticsProvider />
      <Outlet />
      <FloatingTools />
    </QueryClientProvider>
  );
}
