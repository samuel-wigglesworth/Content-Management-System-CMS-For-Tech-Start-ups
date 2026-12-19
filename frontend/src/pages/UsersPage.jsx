import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { UserCircleIcon } from "@heroicons/react/24/outline";
import api from "../lib/api";

const ROLES = ["admin", "editor", "author", "viewer"];
const ROLE_COLORS = {
  admin:  "bg-red-100 text-red-700",
  editor: "bg-brand-100 text-brand-700",
  author: "bg-green-100 text-green-700",
  viewer: "bg-gray-100 text-gray-600",
};

export default function UsersPage() {
  const [users, setUsers] = useState([]);

  async function load() {
    try {
      const { data } = await api.get("/users");
      setUsers(data.data);
    } catch {
      toast.error("Failed to load users");
    }
  }

  useEffect(() => { load(); }, []);

  async function updateUser(id, changes) {
    try {
      await api.patch(`/users/${id}`, changes);
      toast.success("User updated");
      load();
    } catch {
      toast.error("Failed to update user");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Users</h1>

      <div className="card p-0 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-100">
          <thead className="bg-gray-50">
            <tr>
              {["User", "Email", "Role", "Status", "Last Login", "Actions"].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-semibold text-sm">
                        {u.name?.[0]?.toUpperCase()}
                      </div>
                    )}
                    <p className="text-sm font-medium text-gray-900">{u.name}</p>
                  </div>
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">{u.email}</td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => updateUser(u.id, { role: e.target.value })}
                    className={`text-xs font-medium px-2 py-1 rounded-full border-0 cursor-pointer ${ROLE_COLORS[u.role]}`}
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => updateUser(u.id, { is_active: !u.is_active })}
                    className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${
                      u.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                    }`}
                  >
                    {u.is_active ? "Active" : "Inactive"}
                  </button>
                </td>
                <td className="px-4 py-3 text-sm text-gray-500">
                  {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : "Never"}
                </td>
                <td className="px-4 py-3">
                  <UserCircleIcon className="h-5 w-5 text-gray-300" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
