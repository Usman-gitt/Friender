from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="Category",
            fields=[
                (
                    "id",
                    models.CharField(max_length=32, primary_key=True, serialize=False),
                ),
                ("label", models.CharField(max_length=40)),
                ("emoji", models.CharField(max_length=8)),
                (
                    "accent",
                    models.CharField(
                        help_text="Hex colour used for map pins.",
                        max_length=9,
                    ),
                ),
                ("sort_order", models.PositiveIntegerField(default=0)),
            ],
            options={
                "verbose_name_plural": "categories",
                "db_table": "categories",
                "ordering": ["sort_order", "id"],
            },
        ),
    ]
