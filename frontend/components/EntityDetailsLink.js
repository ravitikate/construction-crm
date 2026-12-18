'use client';

import Link from 'next/link';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast } from '@/components/Toast';

export default function EntityDetailsLink({ entity, href, children, className, style, title, onClick, ...props }) {
  const { user } = useAuth();
  const toast = useToast();
  const isProject = entity === 'project';
  const entityLabel = isProject ? 'Project' : 'Tower';
  const canView = user?.user_type !== 'vendor' && hasPerm(user, isProject ? 'projects' : 'subprojects', 'view');
  const unavailableMessage = user?.user_type === 'vendor'
    ? `${entityLabel} details are not available to vendor accounts.`
    : `You don't have permission to view ${entityLabel.toLowerCase()} details.`;

  if (!canView) {
    const showUnavailableMessage = (event) => {
      event.preventDefault();
      event.stopPropagation();
      toast(unavailableMessage, 'err');
    };

    return (
      <span
        {...props}
        className={className}
        title={unavailableMessage}
        role="link"
        aria-disabled="true"
        tabIndex={0}
        onClick={showUnavailableMessage}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') showUnavailableMessage(event);
        }}
        style={{ ...style, cursor: 'not-allowed' }}
      >
        {children}
      </span>
    );
  }

  return <Link {...props} href={href} className={className} style={style} title={title} onClick={onClick}>{children}</Link>;
}
