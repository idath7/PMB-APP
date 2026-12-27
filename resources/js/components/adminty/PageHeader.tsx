import { Link } from '@inertiajs/react';
import { ChevronRight, Home } from 'lucide-react';
import type { ReactNode } from 'react';

interface BreadcrumbItem {
    label: string;
    href?: string;
}

interface PageHeaderProps {
    title: string;
    description?: string;
    icon?: ReactNode;
    iconBgClass?: string;
    breadcrumbs?: BreadcrumbItem[];
    actions?: ReactNode;
}

export function PageHeader({
    title,
    description,
    icon,
    iconBgClass = 'bg-[#01a9ac]',
    breadcrumbs = [],
    actions,
}: PageHeaderProps) {
    return (
        <div className="mb-[30px] flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex items-center gap-5">
                {icon && (
                    <div
                        className={`flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[4px] text-white ${iconBgClass}`}
                        style={{ boxShadow: '0 2px 12px -3px rgba(0, 0, 0, 0.45)' }}
                    >
                        {icon}
                    </div>
                )}
                <div>
                    <h4 className="m-0 text-[20px] leading-tight font-semibold text-[var(--text-heading)]">{title}</h4>
                    {description && <p className="mt-2 mb-0 text-[13px] text-[var(--text-muted)]">{description}</p>}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 lg:justify-end">
                {breadcrumbs.length > 0 && (
                    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px]">
                        <Link
                            href="/admin"
                            className="inline-flex items-center text-[var(--text-muted)] transition-colors hover:text-[#01a9ac]"
                        >
                            <Home className="h-3.5 w-3.5" />
                        </Link>
                        {breadcrumbs.map((item, index) => (
                            <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
                                <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                                {item.href ? (
                                    <Link
                                        href={item.href}
                                        className="text-[var(--text-primary)] transition-colors hover:text-[#01a9ac]"
                                    >
                                        {item.label}
                                    </Link>
                                ) : (
                                    <span className="text-[var(--text-muted)]">{item.label}</span>
                                )}
                            </span>
                        ))}
                    </nav>
                )}
                {actions}
            </div>
        </div>
    );
}
