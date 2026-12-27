import { usePage } from '@inertiajs/react';
import type { SharedProps } from '../types/spmb';

export function usePermission() {
    const { auth } = usePage<SharedProps>().props;
    const user = auth?.user ?? null;
    const permissions = auth?.permissions ?? [];
    const isSuperAdmin = Boolean(user?.is_super_admin);

    function can(permission: string): boolean {
        if (!user || !user.is_active) {
            return false;
        }
        if (isSuperAdmin) {
            return true;
        }
        return permissions.includes(permission);
    }

    function canAny(keys: string[]): boolean {
        return keys.some((key) => can(key));
    }

    return {
        user,
        roles: auth?.roles ?? [],
        permissions,
        isSuperAdmin,
        can,
        canAny,
    };
}
