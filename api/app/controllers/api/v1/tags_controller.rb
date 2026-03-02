# frozen_string_literal: true

module Api
  module V1
    class TagsController < ApplicationController
      before_action :set_tag, only: %i[update destroy]

      def index
        render json: { tags: TagBlueprint.render_as_hash(current_user.tags) }
      end

      def create
        tag = current_user.tags.build(tag_params)
        if tag.save
          render json: { tag: TagBlueprint.render_as_hash(tag) }, status: :created
        else
          render json: { errors: tag.errors.full_messages }, status: :unprocessable_content
        end
      end

      def update
        if @tag.update(tag_params)
          render json: { tag: TagBlueprint.render_as_hash(@tag) }
        else
          render json: { errors: @tag.errors.full_messages }, status: :unprocessable_content
        end
      end

      def destroy
        @tag.destroy
        render json: { message: 'Tag deleted' }
      end

      private

      def set_tag
        @tag = current_user.tags.find(params[:id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def tag_params
        params.permit(:name, :color)
      end
    end
  end
end
