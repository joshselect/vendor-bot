"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Logo } from "./Logo";
import Link from "next/link";
import {
  HouseIcon,
  CalendarDotsIcon,
  UsersThreeIcon,
  ChatsCircleIcon,
  MoneyWavyIcon,
  ListChecksIcon,
} from "@phosphor-icons/react/ssr";
import { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";

function SidebarButtonText({ children }: PropsWithChildren) {
  return (
    <span className="font-medium group-data-active/menu-button:font-bold">
      {children}
    </span>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="mx-auto p-4">
          <Logo />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu className="px-4">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/" />}
              isActive={pathname === "/"}
            >
              <HouseIcon weight="bold" />
              <SidebarButtonText>Overview</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/events" />}
              isActive={
                pathname.startsWith("/events") ||
                pathname.startsWith("/applications")
              }
            >
              <CalendarDotsIcon weight="bold" />
              <SidebarButtonText>Events</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/vendors" />}
              isActive={pathname.startsWith("/vendors")}
            >
              <UsersThreeIcon weight="bold" />
              <SidebarButtonText>Vendors</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/conversations" />}
              isActive={pathname.startsWith("/conversations")}
            >
              <ChatsCircleIcon weight="bold" />
              <SidebarButtonText>Conversations</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/payments" />}
              isActive={pathname.startsWith("/payments")}
            >
              <MoneyWavyIcon weight="bold" />
              <SidebarButtonText>Payment review</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/follow-ups" />}
              isActive={pathname.startsWith("/follow-ups")}
            >
              <ListChecksIcon weight="bold" />
              <SidebarButtonText>Follow-ups</SidebarButtonText>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter />
    </Sidebar>
  );
}
