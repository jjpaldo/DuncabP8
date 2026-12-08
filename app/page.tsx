"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CONFIG } from "@/lib/config";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    router.replace(CONFIG.ROUTES.LOGIN);
  }, [router]);

  return null;
}