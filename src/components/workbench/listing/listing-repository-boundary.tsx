"use client";
import {createContext,useContext,type ReactNode} from "react";
import type {ListingRepositorySession} from "./listing-repository-session";

/** Only a coordinated cutover owner may provide a session. Absence means
 * legacy mode; an unavailable migrated session must not fall back to legacy.
 * No application-wide provider is enabled until all callers are migrated. */
export type ListingPageRepository=Pick<ListingRepositorySession,"getScope"|"getSnapshot"|"subscribe"|"refresh"|"commit"|"resolve">;
type Boundary={status:"loading"}|{status:"error";message:string}|{status:"active";session:ListingPageRepository};
const Context=createContext<Boundary|null>(null);
export function ListingRepositoryBoundary({value,children}:{value:Boundary;children:ReactNode}){
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useListingRepositoryBoundary=()=>useContext(Context);
