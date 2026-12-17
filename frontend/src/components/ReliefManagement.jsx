import React, { useState } from "react";
import { Package, Plus, Truck, Trash2 } from "lucide-react";
import { apiRequest } from "../utils/api";

export default function ReliefManagement({ user, resources, distributions, onRefresh, notify }) {
  const canManageStock = user && ["admin", "coordinator"].includes(user.role);
  const canDistribute = user && ["volunteer", "coordinator", "admin"].includes(user.role);

  const [newSupply, setNewSupply] = useState({
    name: "",
    category: "food",
    unit: "kits",
    available_quantity: 100,
    hub_location: "",
  });

  const [distForm, setDistForm] = useState({
    resource_id: resources[0]?.id || "",
    quantity_distributed: 10,
    recipient_location: "",
    notes: "",
  });

  const handleAddSupply = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/resources", {
        method: "POST",
        body: JSON.stringify(newSupply),
      });
      notify("Relief supply item added to inventory");
      setNewSupply({ name: "", category: "food", unit: "kits", available_quantity: 100, hub_location: "" });
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleRestock = async (item, delta) => {
    try {
      await apiRequest(`/resources/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ available_quantity: item.available_quantity + delta }),
      });
      notify(`Updated stock for ${item.name}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteSupply = async (item) => {
    try {
      await apiRequest(`/resources/${item.id}`, { method: "DELETE" });
      notify(`Removed ${item.name}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDistribute = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/resources/distribute", {
        method: "POST",
        body: JSON.stringify({
          ...distForm,
          resource_id: Number(distForm.resource_id || resources[0]?.id),
        }),
      });
      notify("Relief delivery recorded and inventory updated");
      setDistForm((prev) => ({ ...prev, recipient_location: "", notes: "" }));
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="card-title">
            <Package size={22} color="#ea580c" /> Relief Supplies Inventory & Distribution
          </h2>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Supply Item</th>
                <th>Category</th>
                <th>Hub Location</th>
                <th>Available</th>
                <th>Distributed</th>
                {canManageStock && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {resources.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong></td>
                  <td><span className="badge badge-navy">{r.category}</span></td>
                  <td>{r.hub_location}</td>
                  <td>
                    <strong style={{ color: r.available_quantity < 30 ? "#dc2626" : "#15803d" }}>
                      {r.available_quantity} {r.unit}
                    </strong>
                  </td>
                  <td>{r.distributed_quantity} {r.unit}</td>
                  {canManageStock && (
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => handleRestock(r, 50)}>
                          +50
                        </button>
                        {user.role === "admin" && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleDeleteSupply(r)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        {canDistribute && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Truck size={20} color="#15803d" /> Record Assistance Delivery
              </h3>
            </div>
            <form onSubmit={handleDistribute}>
              <div className="form-group">
                <label>Select Supply Item</label>
                <select
                  className="form-control"
                  value={distForm.resource_id || resources[0]?.id || ""}
                  onChange={(e) => setDistForm({ ...distForm, resource_id: Number(e.target.value) })}
                >
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.available_quantity} {r.unit} left)
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Quantity Delivered *</label>
                  <input
                    type="number"
                    min={1}
                    className="form-control"
                    required
                    value={distForm.quantity_distributed}
                    onChange={(e) => setDistForm({ ...distForm, quantity_distributed: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group">
                  <label>Recipient Location / Camp *</label>
                  <input
                    className="form-control"
                    required
                    value={distForm.recipient_location}
                    onChange={(e) => setDistForm({ ...distForm, recipient_location: e.target.value })}
                    placeholder="e.g., Bellandur Ward / Camp"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Delivery Notes</label>
                <input
                  className="form-control"
                  value={distForm.notes}
                  onChange={(e) => setDistForm({ ...distForm, notes: e.target.value })}
                  placeholder="Handed over to ward coordinator"
                />
              </div>
              <button type="submit" className="btn btn-success" style={{ width: "100%" }}>
                Record Delivery
              </button>
            </form>
          </div>
        )}

        {canManageStock && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Plus size={20} color="#1d4ed8" /> Add New Supply Item
              </h3>
            </div>
            <form onSubmit={handleAddSupply}>
              <div className="form-group">
                <label>Item Name *</label>
                <input
                  className="form-control"
                  required
                  value={newSupply.name}
                  onChange={(e) => setNewSupply({ ...newSupply, name: e.target.value })}
                  placeholder="e.g., ORS & Water Purification Tablets"
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Category</label>
                  <select
                    className="form-control"
                    value={newSupply.category}
                    onChange={(e) => setNewSupply({ ...newSupply, category: e.target.value })}
                  >
                    <option value="food">Food</option>
                    <option value="water">Water</option>
                    <option value="medicine">Medicine</option>
                    <option value="blankets">Blankets</option>
                    <option value="shelter_kit">Shelter Kit</option>
                    <option value="rescue_gear">Rescue Gear</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Unit</label>
                  <input
                    className="form-control"
                    value={newSupply.unit}
                    onChange={(e) => setNewSupply({ ...newSupply, unit: e.target.value })}
                    placeholder="kits / cans / packs"
                  />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Initial Quantity *</label>
                  <input
                    type="number"
                    min={0}
                    className="form-control"
                    required
                    value={newSupply.available_quantity}
                    onChange={(e) => setNewSupply({ ...newSupply, available_quantity: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group">
                  <label>Storage Hub Location *</label>
                  <input
                    className="form-control"
                    required
                    value={newSupply.hub_location}
                    onChange={(e) => setNewSupply({ ...newSupply, hub_location: e.target.value })}
                    placeholder="e.g., Central Depot"
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                Add Supply Stock
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header">
          <h3 className="card-title">Recent Relief Distribution Log</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Quantity</th>
                <th>Recipient Location</th>
                <th>Volunteer</th>
                <th>Notes</th>
                <th>Delivered At</th>
              </tr>
            </thead>
            <tbody>
              {distributions.map((d) => (
                <tr key={d.id}>
                  <td><strong>{d.resource_name}</strong></td>
                  <td>{d.quantity_distributed} {d.resource_unit}</td>
                  <td>{d.recipient_location}</td>
                  <td>{d.volunteer_name || "Control Room"}</td>
                  <td>{d.notes || "-"}</td>
                  <td>{new Date(d.delivered_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
