# Workspace Guidelines & Constraints

## Role-Based Visibility (Sellers Only)
* **Constraint:** All code modifications, UI updates, additions, or features introduced from this point onwards must be visible and active **only** for users logged in with the **seller** role (`role === 'seller'`).
* **Buyer Experience Preservation:** All pages, navigation, and features for the **buyer** role (and guest/unauthenticated users) must remain completely unaffected. They should see the original layouts, features, and behaviors exactly as they existed before.
* **Implementation Pattern:**
  * Retrieve user role: `const { role } = useAuth();`
  * Conditionally render/execute new logic: `role === 'seller'` (or `user?.role === 'seller'`).
