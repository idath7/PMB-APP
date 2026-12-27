import { Head } from '@inertiajs/react';
import { UserCog } from 'lucide-react';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { ProfileEditor } from '../../../components/profile/ProfileEditor';
import type { ProfileViewData } from '../../../components/profile/ProfileEditor';

export default function AdminProfileEdit({ profile }: { profile: ProfileViewData }) {
    return (
        <>
            <Head title="Profil Saya" />
            <PageHeader
                title="Profil Saya"
                description="Kelola foto profil, biodata akun, dan kata sandi masuk Panel Administrasi"
                icon={<UserCog className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Akun' }, { label: 'Profil Saya' }]}
            />
            <ProfileEditor profile={profile} variant="admin" baseUrl="/admin/profile" />
        </>
    );
}
