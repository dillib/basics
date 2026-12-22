import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useTheme } from "./ThemeProvider";
import { ChevronDown, Menu, X, Sun, Moon, Settings } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { User } from "@shared/schema";
import Logo from "./Logo";
import { PRODUCT_AREAS } from "@/data/productFaq";

// Everything but the library, which has its own link.
const STUDY_TOOLS = PRODUCT_AREAS.filter((p) => p.href !== "/topics");

interface HeaderProps {
  isLoggedIn?: boolean;
  onLogin?: () => void;
  onLogout?: () => void;
  user?: User;
  isLoading?: boolean;
}

export default function Header({ isLoggedIn = false, onLogin, onLogout, user, isLoading }: HeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const [location, setLocation] = useLocation();

  // "Get started" means start learning: go to the search box, not a login page.
  const getStarted = () => {
    setIsMenuOpen(false);
    if (location !== "/") setLocation("/");
    let tries = 0;
    const focus = () => {
      const box = document.getElementById("topic-search");
      if (box) box.focus();
      else if (tries++ < 20) setTimeout(focus, 50);
    };
    setTimeout(focus, 50);
  };

  // Subtle elevation once the page scrolls, so the header reads as "floating"
  // over content instead of a static bar that's always the same weight.
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { href: "/why", label: "The Method" },
    { href: "/topics", label: "Topic Library" },
    { href: "/pricing", label: "Pro" },
  ];

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-[background-color,border-color,box-shadow] duration-300 ${
        // At the top of the homepage the header floats over the hero galaxy
        // (HeroSection slides under it); anywhere else, or once scrolled,
        // it's the usual frosted bar.
        location === "/" && !isScrolled && !isMenuOpen
          ? "border-b border-transparent bg-transparent"
          : isScrolled
            ? "border-b border-border bg-background/90 shadow-sm backdrop-blur-xl supports-[backdrop-filter]:bg-background/60"
            : "border-b border-border/50 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60"
      }`}
    >

      <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center" aria-label="BasicsTutor home" data-testid="text-logo">
          <Logo />
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`relative rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                location === link.href
                  ? "text-foreground bg-accent"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
              data-testid={`link-nav-${link.label.toLowerCase()}`}
            >
              {link.label}
            </Link>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={`group inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                STUDY_TOOLS.some((t) => location.startsWith(t.href))
                  ? "text-foreground bg-accent"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
              data-testid="button-nav-study-tools"
            >
              Study tools
              <ChevronDown aria-hidden className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" sideOffset={8} className="w-80 rounded-card p-2">
              {STUDY_TOOLS.map((t) => (
                <DropdownMenuItem key={t.href} asChild className="block rounded-control p-3">
                  <Link href={t.href} className="block cursor-pointer" data-testid={`link-nav-tool-${t.href.slice(1)}`}>
                    <span className="block text-sm font-medium">{t.name}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{t.blurb}</span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-full"
            data-testid="button-theme-toggle"
          >
            {theme === "dark" ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </Button>

          {isLoggedIn ? (
            <div className="hidden md:flex items-center gap-3">
              <Link href="/dashboard">
                <Button variant="ghost" size="sm" className="rounded-full" data-testid="button-dashboard">
                  Dashboard
                </Button>
              </Link>
              {user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="rounded-full hover-elevate" data-testid="button-user-menu">
                      <Avatar className="h-8 w-8 cursor-pointer">
                        <AvatarImage src={user.profileImageUrl || undefined} style={{ objectFit: 'cover' }} />
                        <AvatarFallback className="text-xs">
                          {user.firstName?.[0] || user.email?.[0]?.toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" data-testid="menu-user-profile">
                    <DropdownMenuItem asChild>
                      <Link href="/account" data-testid="link-user-account">
                        Account Settings
                      </Link>
                    </DropdownMenuItem>
                    {user.isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link href="/admin" className="flex items-center gap-2" data-testid="link-admin-dashboard">
                            <Settings className="h-4 w-4" />
                            Admin Dashboard
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onLogout} data-testid="button-logout">
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-3">
              <Button variant="ghost" size="sm" className="rounded-full" onClick={onLogin} data-testid="button-login">
                Sign in
              </Button>
              <Button size="sm" className="rounded-full" onClick={getStarted} data-testid="button-get-started">
                Get started
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden rounded-full"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Toggle menu"
            data-testid="button-menu-toggle"
          >
            {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {isMenuOpen && (
        <div className="md:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-border bg-background">
          <nav className="container mx-auto flex flex-col gap-2 p-4">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  location === link.href
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/50"
                }`}
                onClick={() => setIsMenuOpen(false)}
                data-testid={`link-mobile-${link.label.toLowerCase()}`}
              >
                {link.label}
              </Link>
            ))}
            <p className="px-4 pt-3 text-sm text-muted-foreground">Study tools</p>
            {STUDY_TOOLS.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                className={`rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  location.startsWith(t.href) ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-accent/50"
                }`}
                onClick={() => setIsMenuOpen(false)}
                data-testid={`link-mobile-tool-${t.href.slice(1)}`}
              >
                {t.name}
              </Link>
            ))}
            <div className="flex flex-col gap-2 pt-4 border-t border-border mt-2">
              {isLoggedIn ? (
                <>
                  <Link href="/dashboard" onClick={() => setIsMenuOpen(false)}>
                    <Button variant="ghost" className="w-full justify-start rounded-xl" data-testid="button-mobile-dashboard">
                      Dashboard
                    </Button>
                  </Link>
                  <Link href="/account" onClick={() => setIsMenuOpen(false)}>
                    <Button variant="ghost" className="w-full justify-start rounded-xl" data-testid="link-mobile-account">
                      Account Settings
                    </Button>
                  </Link>
                  {user?.isAdmin && (
                    <Link href="/admin" onClick={() => setIsMenuOpen(false)}>
                      <Button variant="ghost" className="w-full justify-start rounded-xl flex items-center gap-2" data-testid="link-mobile-admin">
                        <Settings className="h-4 w-4" />
                        Admin Dashboard
                      </Button>
                    </Link>
                  )}
                  <Button variant="outline" className="rounded-xl" onClick={onLogout} data-testid="button-mobile-logout">
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" className="rounded-xl" onClick={onLogin} data-testid="button-mobile-login">
                    Sign in
                  </Button>
                  <Button className="rounded-xl" onClick={getStarted} data-testid="button-mobile-get-started">
                    Get started
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
