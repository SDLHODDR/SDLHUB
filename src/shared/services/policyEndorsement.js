import { request } from "./request";
import { PORTALAPI } from "./apiConfig";

/* ========================================
   GET PENDING POLICIES
======================================== */

export const getPendingPolicies = () =>
  request({
    url: PORTALAPI.POLICY_ENDORSEMENT.GET_PENDING_POLICIES,
    method: "GET",
    dedupe: true,
    // No fallback: a failure must reach the caller with the server's message.
  });

/* ========================================
   ACCEPT POLICY
======================================== */

export const acceptPolicy = (payload) =>
  request({
    url: PORTALAPI.POLICY_ENDORSEMENT.ACCEPT_POLICY,
    method: "POST",
    dedupe: true,
    data: payload,
  });