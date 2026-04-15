import React from 'react'
import { useContext } from 'react'
import UserContext from '../context/userContext'
import { Navigate, useNavigate } from 'react-router-dom'


function ProtectedRoute({ children }) {
  const { user } = useContext(UserContext);

  const token = localStorage.getItem("token");
  const storedUser = localStorage.getItem("user");

  const finalUser = user || (storedUser ? JSON.parse(storedUser) : null);

  if (!finalUser || !token) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export {ProtectedRoute}