import { useState } from "react";
import {
  Activity, Archive, CalendarDays, CircleCheck, Leaf, Package, Pencil,
  Plus, ShoppingBag, Users, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { listingState } from "@lastbite/contracts";
import type { Listing, Overview } from "@lastbite/contracts";
import { useApi } from "./api";
import { useAuth } from "./auth";
import { dateTime, money } from "./format";
import { CancelListing, ListingEditor } from "./listing-editor";
import { LoadState, Workspace, WorkspaceAccess } from "./workspace";

const states = { active: "Active", cancelled: "Cancelled", "sold-out": "Sold out", "pickup-ended": "Pickup ended" };

function Stat({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return (
    <div className="stat-card">
      <span className="stat-icon"><Icon size={20} strokeWidth={1.8} /></span>
      <p>{label}</p>
      <strong>{value.toLocaleString()}</strong>
    </div>
  );
}

function ListingTable({ listings, onEdit, onCancel, onCreate }: {
  listings: Listing[];
  onEdit: (listing: Listing) => void;
  onCancel: (listing: Listing) => void;
  onCreate?: () => void;
}) {
  return (
    <section className="dashboard-panel" id="listings" aria-labelledby="listings-heading">
      <div className="panel-header">
        <div><h2 id="listings-heading">Food listings</h2><p>{listings.length} {listings.length === 1 ? "listing" : "listings"}</p></div>
      </div>
      {listings.length === 0 ? (
        <div className="table-empty"><ShoppingBag size={27} /><p>No food listings yet.</p>{onCreate && <button className="button button-outline" onClick={onCreate}>Create your first listing</button>}</div>
      ) : (
        <div className="table-scroll">
          <table aria-label="Food listings">
            <thead><tr><th scope="col">Food</th><th scope="col">Status</th><th scope="col">Price</th><th scope="col">Quantity</th><th scope="col">Pickup time</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {listings.map((listing) => {
                const state = listingState(listing);
                return (
                  <tr key={listing.id}>
                    <th scope="row">
                      <span className="table-food"><span className="table-food-icon"><Leaf size={17} /></span>
                        <span><strong>{listing.name}</strong><small>{listing.provider}</small></span>
                      </span>
                    </th>
                    <td><span className={`status-pill status-${state}`}><i aria-hidden="true" /> {states[state]}</span></td>
                    <td className="table-price">{money(listing.discountedPriceCents)}</td>
                    <td>{listing.quantity}</td>
                    <td><time dateTime={listing.pickupTime}>{dateTime(listing.pickupTime)}</time></td>
                    <td>
                      {listing.status === "active" ? <div className="table-actions">
                        <button className="icon-button" type="button" title="Edit listing" aria-label={`Edit ${listing.name}`} onClick={() => onEdit(listing)}><Pencil size={17} /></button>
                        <button className="icon-button icon-danger" type="button" title="Cancel listing" aria-label={`Cancel ${listing.name}`} onClick={() => onCancel(listing)}><X size={19} /></button>
                      </div> : <span aria-label="No available actions">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ActivityPanel({ listings }: { listings: Listing[] }) {
  return (
    <section className="dashboard-panel activity-panel" id="activity" aria-labelledby="activity-heading">
      <div className="panel-header"><div><h2 id="activity-heading">Recent listing activity</h2><p>Latest change per listing</p></div><Activity size={20} /></div>
      {listings.length === 0 ? <p className="activity-empty">There is no listing activity yet.</p> : (
        <ul className="activity-list">
          {listings.slice(0, 5).map((listing) => (
            <li key={listing.id}>
              <span className="table-food-icon"><CalendarDays size={17} /></span>
              <div><strong>{listing.name}</strong><p>{listing.lastAction === "created" ? "Created" : listing.lastAction === "updated" ? "Updated" : "Cancelled"} · {listing.provider}</p></div>
              <time dateTime={listing.updatedAt}>{dateTime(listing.updatedAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Dashboard({ admin = false, listings, overview, reload }: { admin?: boolean; listings: Listing[]; overview?: Overview; reload: () => void }) {
  const [editor, setEditor] = useState<Listing | null | undefined>();
  const [cancel, setCancel] = useState<Listing>();
  const [notice, setNotice] = useState("");
  const available = listings.filter((listing) => listingState(listing) === "active");

  return (
    <>
      <div className="dashboard-heading">
        <div>
          <h1>{admin ? "Admin dashboard" : "Provider dashboard"}</h1>
          <p>{admin ? "Track surplus food listings and provider activity." : "Share today’s surplus food and manage your available meals."}</p>
        </div>
        {!admin && <button className="button button-primary" onClick={() => setEditor(null)}><Plus size={19} /> New listing</button>}
      </div>
      {overview ? (
        <div className="stat-grid admin-stats">
          <Stat icon={Package} label="Total listings" value={overview.total} />
          <Stat icon={CircleCheck} label="Active listings" value={overview.active} />
          <Stat icon={Users} label="Providers with listings" value={overview.providersWithListings} />
          <Stat icon={ShoppingBag} label="Available meals" value={overview.availableMeals} />
        </div>
      ) : (
        <div className="stat-grid provider-stats">
          <Stat icon={CircleCheck} label="Active listings" value={available.length} />
          <Stat icon={ShoppingBag} label="Available meals" value={available.reduce((total, item) => total + item.quantity, 0)} />
          <Stat icon={Archive} label="Cancelled listings" value={listings.filter((item) => item.status === "cancelled").length} />
        </div>
      )}
      {notice && <p className="success-notice" role="status"><CircleCheck size={18} /> {notice}</p>}
      <ListingTable listings={listings} onEdit={setEditor} onCancel={setCancel} onCreate={admin ? undefined : () => setEditor(null)} />
      {admin && <ActivityPanel listings={listings} />}
      {editor !== undefined && <ListingEditor listing={editor} onClose={() => setEditor(undefined)} onSaved={() => {
        setNotice(editor ? "Listing updated." : "Listing created.");
        setEditor(undefined);
        reload();
      }} />}
      {cancel && <CancelListing listing={cancel} onClose={() => setCancel(undefined)} onSaved={() => {
        setNotice("Listing cancelled.");
        setCancel(undefined);
        reload();
      }} />}
    </>
  );
}

function ProviderDashboard() {
  const { user } = useAuth();
  const result = useApi<{ listings: Listing[] }>("/provider/listings", user);
  return (
    <Workspace>
      {result.data ? <Dashboard listings={result.data.listings} reload={result.reload} /> : <LoadState {...result} />}
      {result.data && result.error && <LoadState {...result} />}
    </Workspace>
  );
}

function AdminDashboard() {
  const { user } = useAuth();
  const result = useApi<Overview>("/admin/overview", user);
  return (
    <Workspace admin>
      {result.data ? <Dashboard admin overview={result.data} listings={result.data.listings} reload={result.reload} /> : <LoadState {...result} />}
      {result.data && result.error && <LoadState {...result} />}
    </Workspace>
  );
}

export function ProviderPage() {
  return <WorkspaceAccess role="provider"><ProviderDashboard /></WorkspaceAccess>;
}

export function AdminPage() {
  return <WorkspaceAccess role="admin"><AdminDashboard /></WorkspaceAccess>;
}
