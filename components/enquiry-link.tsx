'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { useOpenEnquiry } from './enquiry-navigation';

// Ordinary links keep Next navigation; enquiry links open the ready form locally.
export default function EnquiryLink({ href, onClick, ...props }: ComponentProps<typeof Link>) {
  const open = useOpenEnquiry();
  const destination = typeof href === 'string' ? href : null;
  const enquiry = destination?.split('?')[0] === '/enquiry';
  return <Link {...props} href={href} prefetch={enquiry ? false : props.prefetch} onClick={event => {
    onClick?.(event);
    if (!open || !enquiry || !destination || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (props.target && props.target !== '_self') || props.download) return;
    event.preventDefault();
    open(destination);
  }}/>;
}
