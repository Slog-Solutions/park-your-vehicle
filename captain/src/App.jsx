import React from "react";
import { Routes, Route } from "react-router-dom";

import Register from "./component/Register";
import Login from "./component/Login";

import { AdminDashboard } from "./admin/component/AdminDashboard";
import { AdminRequest } from "./admin/component/page/AdminRequest";
import AdminnLayout from "./layout/AdminLayout";
import { ProtectedRoute } from "./component/ProtectedRoute";
import CaptainsData from "./admin/component/page/CaptainsData";
import ChatSupport from "./admin/component/page/ChatSupport";

function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<Register />} />
      <Route path="/login" element={<Login />} />

      {/* Protected admin routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminnLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="request" element={<AdminRequest />} />
        <Route path="captains" element={<CaptainsData />} />
        <Route path="chat" element={<ChatSupport />} />
      </Route>
    </Routes>
  );
}

export default App;
