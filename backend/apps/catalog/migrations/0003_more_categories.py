from django.db import migrations

CATEGORIES = [
    {"id": "language", "label": "Language exchange", "emoji": "🗣️", "accent": "#63b3ed", "sort_order": 10},
    {"id": "boardgames", "label": "Board games & culture", "emoji": "🎲", "accent": "#a0aec0", "sort_order": 11},
    {"id": "walk", "label": "Casual walk", "emoji": "🚶", "accent": "#68d391", "sort_order": 12},
    {"id": "cycling", "label": "Cycling", "emoji": "🚲", "accent": "#4fd1c5", "sort_order": 13},
    {"id": "other", "label": "Other", "emoji": "✨", "accent": "#cbd5e0", "sort_order": 14},
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    for row in CATEGORIES:
        Category.objects.update_or_create(id=row["id"], defaults=row)


def unseed_categories(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    Category.objects.filter(id__in=[row["id"] for row in CATEGORIES]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0002_seed_categories"),
    ]

    operations = [
        migrations.RunPython(seed_categories, unseed_categories),
    ]
