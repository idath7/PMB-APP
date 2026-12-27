use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use laravel::time::civil::Date;

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub nip: Option<String>,
    pub previous_school_name: Option<String>,
    pub birth_date: Option<Date>,
    pub nisn: Option<String>,
    #[serde(skip)]
    pub avatar_path: Option<String>,
    pub gender: Option<String>,
    pub birth_place: Option<String>,
    pub address: Option<String>,
    #[default]
    pub user_type: String,
    #[default]
    pub is_super_admin: bool,
    #[default]
    pub is_active: bool,
    #[default]
    pub must_change_password: bool,
    pub email_verified_at: Option<Timestamp>,
    pub last_login_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl User {
    pub fn is_admin_panel_user(&self) -> bool {
        self.is_active && (self.is_super_admin || self.user_type == "admin")
    }

    pub fn is_applicant_user(&self) -> bool {
        self.is_active && !self.is_super_admin && self.user_type == "applicant"
    }

    pub fn has_real_email(&self) -> bool {
        let lower = self.email.trim().to_ascii_lowercase();
        !lower.is_empty() && !lower.ends_with("@pendaftar.spmb.local")
    }

    pub fn avatar_url(&self) -> Option<String> {
        self.avatar_path.as_deref().filter(|p| !p.trim().is_empty()).map(|_| {
            let ts = self.updated_at.as_second();
            if self.is_super_admin || self.user_type == "admin" {
                format!("/admin/profile/avatar?v={ts}")
            } else {
                format!("/portal/profile/avatar?v={ts}")
            }
        })
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn admin(self) -> Self {
        self.state(|user, _| user.user_type("admin").is_active(true))
    }

    pub fn super_admin(self) -> Self {
        self.state(|user, _| user.user_type("admin").is_super_admin(true).is_active(true))
    }

    pub fn inactive(self) -> Self {
        self.state(|user, _| user.is_active(false))
    }
}
