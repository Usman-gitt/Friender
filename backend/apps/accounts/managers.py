from django.contrib.auth.models import BaseUserManager


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(
        self,
        email: str,
        handle: str,
        display_name: str,
        password: str | None,
        **extra_fields,
    ):
        if not email:
            raise ValueError("Users must have an email address")
        if not handle:
            raise ValueError("Users must have a handle")

        user = self.model(
            email=self.normalize_email(email).lower(),
            handle=handle.lower(),
            display_name=display_name,
            **extra_fields,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, handle, display_name, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, handle, display_name, password, **extra_fields)

    def create_superuser(self, email, handle, display_name, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        return self._create_user(email, handle, display_name, password, **extra_fields)
