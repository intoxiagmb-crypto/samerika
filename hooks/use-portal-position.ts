'use client';
import {useEffect,useLayoutEffect} from 'react';

type ListState={search:string;filter:string;showDeleted:boolean};
type Position={x:number;y:number;drawer:number;expanded:boolean[]};

// Each history entry owns its position, including nested project → document drawers.
export function rememberPortalPosition(filters:ListState){
 const drawer=document.querySelector<HTMLElement>('.detail-drawer');
 const position:Position={x:window.scrollX,y:window.scrollY,drawer:drawer?.scrollTop||0,expanded:drawer?Array.from(drawer.querySelectorAll('details'),item=>item.open):[]};
 window.history.replaceState({...window.history.state,portalPosition:position,portalFilters:filters},'');
}

export function usePortalPosition(view:string,detailId?:string){
 useEffect(()=>{
  const previous=window.history.scrollRestoration;
  window.history.scrollRestoration='manual';
  return()=>{window.history.scrollRestoration=previous;};
 },[]);
 useLayoutEffect(()=>{
  const position=window.history.state?.portalPosition as Position|undefined;
  const drawer=document.querySelector<HTMLElement>('.detail-drawer');
  if(drawer){
   drawer.querySelectorAll('details').forEach((item,index)=>{item.open=position?.expanded[index]||false;});
   drawer.scrollTop=position?.drawer||0;
  }
  if(position)window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
 },[view,detailId]);
}
