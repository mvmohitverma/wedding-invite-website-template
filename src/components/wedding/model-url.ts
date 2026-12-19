import {useContext,useEffect,useState,createContext} from 'react';
import {useThree} from '@react-three/fiber';
import {useGLTF} from '@react-three/drei';
import {GLTFLoader} from 'three-stdlib';
import {peek} from 'suspend-react';
import * as THREE from 'three';
export const ModelQualityContext=createContext(false);
export function useModelUrl(name:string,base='/assets/models-fast-v4'){
 const mobile=useThree(s=>s.size.width<760),requested=useContext(ModelQualityContext);const [highReady,setHighReady]=useState(false);const lite=base==='/assets/rig-v5'?'/assets/rig-lite':'/assets/models-lite';const low=(mobile?lite:base)+'/'+name+'-mobile.glb',high=base+'/'+name+'.glb';const raw=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('qaRaw')==='1';
 useEffect(()=>{setHighReady(false);if(mobile||raw||!requested)return;let checks=0;useGLTF.preload(high,false,true);const timer=window.setInterval(()=>{try{if(peek([GLTFLoader,high])){setHighReady(true);clearInterval(timer)}else if(++checks>240)clearInterval(timer)}catch{clearInterval(timer)}},250);return()=>clearInterval(timer)},[high,mobile,raw,requested]);
 return raw?(base==='/assets/models-fast-v4'?'/assets/models/'+name+'.glb':high):highReady?high:low;
}
export {bakeStaticGeometry} from './mesh-utils';
