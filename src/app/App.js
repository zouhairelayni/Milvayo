// /src/app/App.js
import {useEffect} from 'react';
import {getSparkAccount} from '../cloud/auth/client';
import AppGestureRoot from './AppGestureRoot';
import ModernApp from './ModernApp';

// Milvayo has one UI. Legacy domain modules remain the business-rule authority.
export default function App(){useEffect(()=>{getSparkAccount();},[]);return <AppGestureRoot><ModernApp/></AppGestureRoot>;}
