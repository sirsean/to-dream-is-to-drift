export function Icon({name,size=18}:{name:string;size?:number}) {
  const paths:Record<string,React.ReactNode>={
    search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></>,
    arrow:<path d="M5 12h14m-5-5 5 5-5 5"/>,
    back:<path d="M19 12H5m5-5-5 5 5 5"/>,
    close:<path d="m6 6 12 12M6 18 18 6"/>,
    filter:<><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></>,
    reset:<><path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/></>,
    expand:<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>,
    check:<path d="m5 12 4 4L19 6"/>,
    download:<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>,
    cube:<><path d="m12 3 9 5v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9"/></>,
    image:<><rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/></>,
    plate:<><rect x="3" y="3" width="18" height="18"/><path d="M7 7h10M7 11h5M7 17h10M17 7v6"/></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">{paths[name]||paths.arrow}</svg>;
}
