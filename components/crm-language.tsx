'use client';
import {Children,cloneElement,createContext,isValidElement,useContext,useEffect,useState,type ReactElement,type ReactNode} from 'react';
import {translateCrm} from '@/lib/crm-language.mjs';
type Language='en'|'hi';
const Context=createContext<{language:Language;change:(language:Language)=>Promise<void>;busy:boolean;error:string}>({language:'en',change:async()=>{},busy:false,error:''});
export function CrmLanguageProvider({user,children}:{user:{id:string;profile?:{language?:string}};children:ReactNode}){
 const [language,setLanguage]=useState<Language>(user.profile?.language==='hi'?'hi':'en');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;const value=user.profile?.language;queueMicrotask(()=>{let saved='';try{saved=localStorage.getItem(`crm-language:${user.id}`)||'';}catch{}if(active)setLanguage(value==='hi'||(!value&&saved==='hi')?'hi':'en');});return()=>{active=false;};},[user.id,user.profile?.language]); // Account preference wins over this device's fallback.
 async function change(next:Language){
  if(busy||next===language)return;const previous=language;setLanguage(next);setBusy(true);setError('');
  try{const response=await fetch('/api/business',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preference.language',data:{language:next}})});if(!response.ok)throw new Error();try{localStorage.setItem(`crm-language:${user.id}`,next);}catch{}}
  catch{setLanguage(previous);setError('Could not save language. Please try again.');}finally{setBusy(false);}
 }
 return <Context.Provider value={{language,change,busy,error}}><div lang={language} data-crm-language={language}>{children}</div></Context.Provider>;
}
export function useCrmLanguage(){return useContext(Context);}
export function CrmLanguageSwitch(){const {language,change,busy,error}=useCrmLanguage();return <div><div className="crm-language" role="group" aria-label="CRM language" translate="no"><button type="button" lang="en" disabled={busy} aria-pressed={language==='en'} onClick={()=>void change('en')}>English</button><button type="button" lang="hi" disabled={busy} aria-pressed={language==='hi'} onClick={()=>void change('hi')}>हिंदी</button></div>{error&&<span role="alert" className="crm-language-error">{translateCrm(error,language)}</span>}</div>;}
// Translate React-rendered presentation only. Never mutate DOM text or persisted
// values: controlled form values, identifiers, event handlers and refs stay intact.
export function localizeCrmTree(node:ReactNode,language:Language):ReactNode{
 if(typeof node==='string')return translateCrm(node,language);
 if(Array.isArray(node))return Children.map(node,child=>localizeCrmTree(child,language));
 if(!isValidElement(node))return node;
 const element=node as ReactElement<Record<string,unknown>>;const props=element.props;
 if(element.type===CrmRaw||props.translate==='no'||['svg','script','style','textarea'].includes(String(element.type)))return node;
 const updates:Record<string,unknown>={};
 for(const name of ['aria-label','placeholder','title','data-label','alt'])if(typeof props[name]==='string')updates[name]=translateCrm(props[name],language);
 // Native options without a value otherwise submit their translated label.
 if(element.type==='option'&&props.value===undefined)updates.value=Children.toArray(props.children as ReactNode).filter(value=>typeof value==='string'||typeof value==='number').join('');
 if(props.children!==undefined)updates.children=localizeCrmTree(props.children as ReactNode,language);
 return cloneElement(element,updates);
}
export function CrmContent({children}:{children:ReactNode}){const {language}=useCrmLanguage();return localizeCrmTree(children,language);}

export function CrmRaw({children}:{children:ReactNode}){return children;}
