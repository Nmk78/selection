"use client";

import { useAuthToken } from "@convex-dev/auth/react";
import { useCallback, useEffect, useRef } from "react";

// Returns a function that gives the Authorization header for the signed-in user,
// for calls to our own API routes (photo upload and delete), which check for an admin.
export function useAdminAuthHeaders() {
  const token = useAuthToken();
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  return useCallback((): Record<string, string> => {
    const current = tokenRef.current;
    return current ? { Authorization: `Bearer ${current}` } : {};
  }, []);
}
