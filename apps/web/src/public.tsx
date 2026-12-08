import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, Leaf, LogOut, MapPin, ShoppingBag, Sprout, Utensils } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { signOut } from "firebase/auth";
import { dietaryLabels } from "@lastbite/contracts";
import type { Listing } from "@lastbite/contracts";
import { useApi } from "./api";
import { useAuth, workspaceFor } from "./auth";
import { dateTime, money } from "./format";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={light ? "brand brand-light" : "brand"} aria-label="LastBite home">
      <span className="brand-icon"><Leaf size={19} strokeWidth={2.2} aria-hidden="true" /></span>
      <span>LastBite<span className="brand-dot">.</span></span>
    </Link>
  );
}

export function PublicLayout() {
  const { auth, user, role, demo } = useAuth();
  return (
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <NavLink to="/food">Browse food</NavLink>
            <a className="how-nav" href="/#how-it-works">How it works</a>
          </nav>
          <div className="public-account">
            {user && role !== "consumer" && <Link className="button button-outline" to={workspaceFor(role)}>Dashboard <ArrowUpRight size={16} /></Link>}
            {user && auth ? (
              <button className="button button-quiet" onClick={() => void signOut(auth)} aria-label="Sign out"><LogOut size={18} /></button>
            ) : <Link className="button button-outline" to="/login">Sign in <ArrowUpRight size={16} /></Link>}
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="public-footer">
        <div className="public-width footer-inner">
          <Brand />
          <span>{demo ? "Local demo · Sample listings" : "Surplus food from local providers"}</span>
          <Link to="/food">Browse food <ArrowRight size={15} /></Link>
        </div>
      </footer>
    </div>
  );
}

function FoodCard({ listing }: { listing: Listing }) {
  return (
    <article className="food-card">
      <div className="food-card-top">
        <span className="food-icon"><ShoppingBag size={21} strokeWidth={1.7} /></span>
        <span className="quantity-label">{listing.quantity} left</span>
      </div>
      <div>
        <p className="provider-label">{listing.provider}</p>
        <h3>{listing.name}</h3>
        <p className="food-description">{listing.description}</p>
      </div>
      {listing.dietary.length > 0 && (
        <ul className="dietary-tags" aria-label="Dietary information">
          {listing.dietary.map((item) => <li key={item}>{dietaryLabels[item]}</li>)}
        </ul>
      )}
      <div className="pickup-line"><Clock3 size={15} /><time dateTime={listing.pickupTime}>{dateTime(listing.pickupTime)}</time></div>
      <div className="food-price"><strong>{money(listing.discountedPriceCents)}</strong><del>{money(listing.originalPriceCents)}</del></div>
    </article>
  );
}

function FoodListings({ preview = false }: { preview?: boolean }) {
  const { data, error, loading, reload } = useApi<{ listings: Listing[] }>("/food");
  if (loading && !data) return <p className="state-box" role="status">Finding available meals…</p>;
  if (error) return <div className="state-box"><p role="alert">{error}</p><button className="button button-outline" onClick={reload}>Try again</button></div>;
  const items = data?.listings ?? [];
  if (items.length === 0) return <p className="state-box">There are no meals available right now. Check back later.</p>;
  return <div className="food-grid">{(preview ? items.slice(0, 3) : items).map((listing) => <FoodCard key={listing.id} listing={listing} />)}</div>;
}

export function LandingPage() {
  return (
    <main>
      <section className="hero public-width">
        <div className="hero-copy">
          <p className="eyebrow"><Sprout size={17} /> Rescue surplus food</p>
          <h1>Good food deserves a <em>second chance.</em></h1>
          <p className="hero-description">Discover surplus meals from local kitchens, bakeries and shops. Pick up something delicious for less and help keep good food out of the bin.</p>
          <div className="hero-actions">
            <Link to="/food" className="button button-primary">Find available food <ArrowUpRight size={18} /></Link>
            <a href="#how-it-works" className="button button-text">How it works <ArrowDown size={17} /></a>
          </div>
        </div>
        <div className="hero-visual">
          <img src="/lastbite-meal.webp" alt="A takeaway box of seasonal vegetables, grains and chickpeas" fetchPriority="high" />
        </div>
      </section>
      <section className="public-width preview-section" aria-labelledby="available-title">
        <div className="section-heading">
          <div><p className="eyebrow"><MapPin size={16} /> From local kitchens</p><h2 id="available-title">Available to pick up</h2></div>
          <Link to="/food" className="button button-outline">View all food <ArrowRight size={17} /></Link>
        </div>
        <FoodListings preview />
      </section>
      <section id="how-it-works" className="how-section">
        <div className="public-width">
          <h2>How LastBite works</h2>
          <div className="how-grid">
            <div><ShoppingBag /><h3>Browse surplus meals</h3><p>See what local providers have left, including prices and dietary information.</p></div>
            <div><Clock3 /><h3>Find a pickup time</h3><p>Check how many portions are available and when the provider offers pickup.</p></div>
            <div><Utensils /><h3>Make less food go to waste</h3><p>Meal reservations and payment are planned for a later release.</p></div>
          </div>
        </div>
      </section>
    </main>
  );
}

export function BrowsePage() {
  return (
    <main className="public-width browse-page">
      <p className="eyebrow"><MapPin size={16} /> From local kitchens</p>
      <h1>Browse food</h1>
      <p className="browse-intro">See today's available surplus meals, prices and pickup times.</p>
      <FoodListings />
    </main>
  );
}
