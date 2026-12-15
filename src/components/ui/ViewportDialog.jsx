import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Native modal top layer is independent of transformed page ancestors.
export default function ViewportDialog({ label, onClose, busy=false, children }) {
    const ref=useRef(null);
    useLayoutEffect(()=>{
        const dialog=ref.current;
        const previous=document.activeElement;
        const overflow=document.body.style.overflow;
        dialog.showModal();
        document.body.style.overflow='hidden';
        return ()=>{
            if(dialog.open)dialog.close();
            document.body.style.overflow=overflow;
            if(previous instanceof HTMLElement && previous.isConnected)previous.focus({preventScroll:true});
        };
    },[]);
    return createPortal(<dialog ref={ref} className="jv-viewport-dialog" aria-label={label} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>{children}</dialog>,document.body);
}
