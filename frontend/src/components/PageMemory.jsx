import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { rememberPage, rememberReferrer } from "../utils/returnpage";

// Renders nothing. Watches which page the visitor is on so the sign-up page can send them back to it (see utils/pageMemory.js).
export default function PageMemory() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    rememberReferrer();
  }, []);
  useEffect(() => {
    rememberPage(`${pathname}${search}${hash}`);
  }, [pathname, search, hash]);
  return null;
}