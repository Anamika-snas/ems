"use client";

import { useState } from "react";
import { EnhancedEventCalendar } from "./enhanced-event-calendar";
import { IICEventCalendar } from "./iic-event-calendar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar, Settings } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { useSession } from "next-auth/react";
import { useUserRole } from "@/components/discover/useUserRole";

export function CalendarIntegration() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // Only staff plan IIC events; everyone else just browses the calendar.
  const { data: session } = useSession();
  const role = useUserRole(session?.user?.email);
  const staff = role === "admin" || role === "faculty";
  return (
    <div className="w-full">
      <Tabs defaultValue="enhanced" className="w-full">
        <PageHeading
          className="mb-6"
          title="Event Management Calendar"
          actions={
            <>
              <div ref={setSlot} className="flex flex-wrap items-center" />
              <TabsList
                className={`grid w-fit ${staff ? "grid-cols-2" : "grid-cols-1"}`}
              >
                <TabsTrigger
                  value="enhanced"
                  className="flex items-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  Enhanced View
                </TabsTrigger>
                {staff && (
                  <TabsTrigger
                    value="admin"
                    className="flex items-center gap-2"
                  >
                    <Settings className="w-4 h-4" />
                    Admin View
                  </TabsTrigger>
                )}
              </TabsList>
            </>
          }
        />

        <TabsContent value="enhanced">
          <EnhancedEventCalendar actionsSlot={slot} canCreate={staff} />
        </TabsContent>

        {staff && (
          <TabsContent value="admin">
            <IICEventCalendar />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
